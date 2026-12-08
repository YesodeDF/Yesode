export const PIPELINE_STAGES = [
  'new_lead',
  'triage',
  'qualified',
  'discovery',
  'proposal_sent',
  'negotiation',
  'won',
  'lost',
] as const;

export type PipelineStage = (typeof PIPELINE_STAGES)[number];

export function isValidPipelineStage(value: string): value is PipelineStage {
  return (PIPELINE_STAGES as readonly string[]).includes(value);
}

export function assertPipelineStage(value: string): PipelineStage {
  if (!isValidPipelineStage(value)) {
    throw new Error(`Invalid pipeline stage: ${value}`);
  }
  return value;
}

export interface OpportunityProps {
  id: number;
  companyId: number;
  primaryContactId: number | null;
  sourceLeadId: number | null;
  title: string;
  estimatedValue: string;
  currency: string;
  stage: PipelineStage;
  nextAction: string;
  lossReason: string | null;
}

export class Opportunity {
  private props: OpportunityProps;

  private constructor(props: OpportunityProps) {
    this.props = props;
  }

  public static rehydrate(props: OpportunityProps): Opportunity {
    return new Opportunity({ ...props });
  }

  public get id(): number {
    return this.props.id;
  }

  public get companyId(): number {
    return this.props.companyId;
  }

  public get title(): string {
    return this.props.title;
  }

  public get estimatedValue(): string {
    return this.props.estimatedValue;
  }

  public get currency(): string {
    return this.props.currency;
  }

  public get stage(): PipelineStage {
    return this.props.stage;
  }

  public get lossReason(): string | null {
    return this.props.lossReason;
  }

  public get nextAction(): string {
    return this.props.nextAction;
  }

  public moveToStage(
    rawToStage: string,
    options: { lossReason?: string; nextAction?: string } = {},
  ): { fromStage: PipelineStage; toStage: PipelineStage } {
    const toStage = assertPipelineStage(rawToStage);
    const fromStage = this.props.stage;

    if (fromStage === 'won' && toStage !== 'won') {
      throw new Error('Cannot move a won opportunity back to an open or lost stage.');
    }

    this.props.stage = toStage;
    if (options.lossReason?.trim()) {
      this.props.lossReason = options.lossReason.trim();
    }
    if (options.nextAction !== undefined) {
      this.props.nextAction = options.nextAction.trim();
    }

    return { fromStage, toStage };
  }

  public markWonForConversion(): { changed: boolean; fromStage: PipelineStage } {
    const fromStage = this.props.stage;
    if (fromStage === 'lost') {
      throw new Error('Cannot convert a lost opportunity to client without reopening it first.');
    }
    if (fromStage === 'won') {
      return { changed: false, fromStage };
    }
    this.props.stage = 'won';
    return { changed: true, fromStage };
  }
}
