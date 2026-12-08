import type { SqlExecutor, UnitOfWork } from '../../platform/persistence/UnitOfWork.ts';
import { AuditLogService } from '../../audit/AuditLogService.ts';
import { assertPipelineStage, Opportunity, type PipelineStage } from '../domain/Opportunity.ts';

export interface OpportunityDto {
  id: number;
  companyId: number;
  primaryContactId: number | null;
  sourceLeadId: number | null;
  title: string;
  estimatedValue: string;
  currency: string;
  stageSlug: string;
  probability: number | null;
  ownerUserId: number | null;
  nextAction: string;
  nextActionDueAt: string | null;
  expectedCloseDate: string | null;
  lossReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CrmPersistencePort {
  insertOpportunity(
    tx: SqlExecutor,
    input: {
      companyId: number;
      primaryContactId: number | null;
      sourceLeadId: number | null;
      title: string;
      estimatedValue: string;
      currency: string;
      stageSlug: PipelineStage;
      ownerUserId: number;
      nextAction: string;
      nextActionDueAt: string | null;
      expectedCloseDate: string | null;
    },
  ): Promise<OpportunityDto>;
  findOpportunityForUpdate(tx: SqlExecutor, opportunityId: number): Promise<Opportunity | null>;
  saveOpportunityStage(
    tx: SqlExecutor,
    opportunity: Opportunity,
    actorId: number,
  ): Promise<OpportunityDto>;
  recordStageHistory(
    tx: SqlExecutor,
    input: {
      opportunityId: number;
      fromStage: PipelineStage | null;
      toStage: PipelineStage;
      actorId: number;
      actorEmail: string;
      note: string | null;
    },
  ): Promise<void>;
  markLeadConverted(tx: SqlExecutor, leadId: number): Promise<void>;
}

export interface ClientConversionPort {
  findContractIdByOpportunity(tx: SqlExecutor, opportunityId: number): Promise<number | null>;
  promoteCompanyToClient(tx: SqlExecutor, companyId: number, actorId: number): Promise<void>;
  createContractIdempotent(
    tx: SqlExecutor,
    input: {
      companyId: number;
      opportunityId: number;
      title: string;
      scopeSummary: string;
      contractValue: string;
      currency: string;
      actorId: number;
    },
  ): Promise<number>;
  createInitialProject(
    tx: SqlExecutor,
    input: {
      companyId: number;
      opportunityId: number;
      contractId: number;
      name: string;
      scopeSummary: string;
      actorId: number;
    },
  ): Promise<number>;
}

export class CreateOpportunityUseCase {
  private readonly uow: UnitOfWork;
  private readonly crmPort: CrmPersistencePort;

  constructor(uow: UnitOfWork, crmPort: CrmPersistencePort) {
    this.uow = uow;
    this.crmPort = crmPort;
  }

  public async execute(
    input: {
      companyId: number;
      primaryContactId?: number | null;
      sourceLeadId?: number | null;
      title: string;
      estimatedValue?: string | number;
      currency?: string;
      stageSlug?: string;
      nextAction?: string;
      nextActionDueAt?: string | null;
      expectedCloseDate?: string | null;
    },
    actor: { id: number; email: string },
  ): Promise<OpportunityDto> {
    const stageSlug = assertPipelineStage(input.stageSlug || 'qualified');
    const title = input.title.trim();
    if (!title) throw new Error('Opportunity title is required.');

    return this.uow.execute(async (tx) => {
      const created = await this.crmPort.insertOpportunity(tx, {
        companyId: input.companyId,
        primaryContactId: input.primaryContactId ?? null,
        sourceLeadId: input.sourceLeadId ?? null,
        title,
        estimatedValue: String(input.estimatedValue ?? '0.00'),
        currency: (input.currency || 'BRL').toUpperCase(),
        stageSlug,
        ownerUserId: actor.id,
        nextAction: input.nextAction?.trim() || '',
        nextActionDueAt: input.nextActionDueAt || null,
        expectedCloseDate: input.expectedCloseDate || null,
      });

      await this.crmPort.recordStageHistory(tx, {
        opportunityId: created.id,
        fromStage: null,
        toStage: stageSlug,
        actorId: actor.id,
        actorEmail: actor.email,
        note: 'Created opportunity',
      });

      if (input.sourceLeadId) {
        await this.crmPort.markLeadConverted(tx, input.sourceLeadId);
      }

      await AuditLogService.record(tx, {
        actorUserId: actor.id,
        actorEmail: actor.email,
        entityType: 'opportunity',
        entityId: created.id,
        action: 'create',
        summary: {
          stageSlug,
          estimatedValue: created.estimatedValue,
          currency: created.currency,
        },
      });

      return created;
    });
  }
}

export class MoveOpportunityStageUseCase {
  private readonly uow: UnitOfWork;
  private readonly crmPort: CrmPersistencePort;

  constructor(uow: UnitOfWork, crmPort: CrmPersistencePort) {
    this.uow = uow;
    this.crmPort = crmPort;
  }

  public async execute(
    opportunityId: number,
    input: { toStage: string; note?: string; lossReason?: string; nextAction?: string },
    actor: { id: number; email: string },
  ): Promise<OpportunityDto | null> {
    return this.uow.execute(async (tx) => {
      const opp = await this.crmPort.findOpportunityForUpdate(tx, opportunityId);
      if (!opp) return null;

      const { fromStage, toStage } = opp.moveToStage(input.toStage, {
        lossReason: input.lossReason,
        nextAction: input.nextAction,
      });

      const updated = await this.crmPort.saveOpportunityStage(tx, opp, actor.id);

      await this.crmPort.recordStageHistory(tx, {
        opportunityId,
        fromStage,
        toStage,
        actorId: actor.id,
        actorEmail: actor.email,
        note: input.note?.trim() || null,
      });

      await AuditLogService.record(tx, {
        actorUserId: actor.id,
        actorEmail: actor.email,
        entityType: 'opportunity',
        entityId: opportunityId,
        action: 'stage_change',
        summary: { fromStage, toStage, lossReason: opp.lossReason },
      });

      return updated;
    });
  }
}

export class ConvertWonOpportunityToClientUseCase {
  private readonly uow: UnitOfWork;
  private readonly crmPort: CrmPersistencePort;
  private readonly clientPort: ClientConversionPort;

  constructor(uow: UnitOfWork, crmPort: CrmPersistencePort, clientPort: ClientConversionPort) {
    this.uow = uow;
    this.crmPort = crmPort;
    this.clientPort = clientPort;
  }

  public async execute(
    input: {
      opportunityId: number;
      contractTitle?: string;
      scopeSummary?: string;
      createProject?: boolean;
      projectName?: string;
    },
    actor: { id: number; email: string },
  ): Promise<{
    companyId: number;
    contractId: number;
    projectId: number | null;
    alreadyConverted: boolean;
  }> {
    return this.uow.execute(async (tx) => {
      const opp = await this.crmPort.findOpportunityForUpdate(tx, input.opportunityId);
      if (!opp) {
        throw new Error('Opportunity not found.');
      }

      const existingContractId = await this.clientPort.findContractIdByOpportunity(
        tx,
        input.opportunityId,
      );
      if (existingContractId !== null) {
        return {
          companyId: opp.companyId,
          contractId: existingContractId,
          projectId: null,
          alreadyConverted: true,
        };
      }

      const conversion = opp.markWonForConversion();
      if (conversion.changed) {
        await this.crmPort.saveOpportunityStage(tx, opp, actor.id);
        await this.crmPort.recordStageHistory(tx, {
          opportunityId: opp.id,
          fromStage: conversion.fromStage,
          toStage: 'won',
          actorId: actor.id,
          actorEmail: actor.email,
          note: 'Converted to client',
        });
      }

      await this.clientPort.promoteCompanyToClient(tx, opp.companyId, actor.id);

      const contractId = await this.clientPort.createContractIdempotent(tx, {
        companyId: opp.companyId,
        opportunityId: opp.id,
        title: (input.contractTitle || opp.title).trim(),
        scopeSummary: input.scopeSummary?.trim() || '',
        contractValue: opp.estimatedValue || '0.00',
        currency: opp.currency || 'BRL',
        actorId: actor.id,
      });

      let projectId: number | null = null;
      if (input.createProject) {
        projectId = await this.clientPort.createInitialProject(tx, {
          companyId: opp.companyId,
          opportunityId: opp.id,
          contractId,
          name: (input.projectName || opp.title).trim(),
          scopeSummary: input.scopeSummary?.trim() || '',
          actorId: actor.id,
        });
      }

      await AuditLogService.record(tx, {
        actorUserId: actor.id,
        actorEmail: actor.email,
        entityType: 'client_conversion',
        entityId: opp.companyId,
        action: 'convert_won_opportunity',
        summary: { opportunityId: opp.id, contractId, projectId },
      });

      return { companyId: opp.companyId, contractId, projectId, alreadyConverted: false };
    });
  }
}
