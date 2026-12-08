import test from 'node:test';
import assert from 'node:assert/strict';
import { Opportunity } from '../../apps/console/src/crm/domain/Opportunity.ts';

test('Fase 3 CRM Domain: Opportunity validates pipeline stages and protects won state', () => {
  const opp = Opportunity.rehydrate({
    id: 1,
    companyId: 2,
    primaryContactId: null,
    sourceLeadId: null,
    title: 'Plataforma Enterprise',
    estimatedValue: '50000.00',
    currency: 'BRL',
    stage: 'qualified',
    nextAction: 'Agendar discovery',
    lossReason: null,
  });

  assert.throws(() => opp.moveToStage('invalid_stage'), /Invalid pipeline stage/);

  const transition = opp.moveToStage('proposal_sent', { nextAction: 'Enviar proposta' });
  assert.equal(transition.fromStage, 'qualified');
  assert.equal(transition.toStage, 'proposal_sent');
  assert.equal(opp.stage, 'proposal_sent');

  const conv1 = opp.markWonForConversion();
  assert.equal(conv1.changed, true);
  assert.equal(opp.stage, 'won');

  // Idempotent on second conversion call
  const conv2 = opp.markWonForConversion();
  assert.equal(conv2.changed, false);

  // Cannot move won opportunity back to open/lost
  assert.throws(() => opp.moveToStage('lost'), /Cannot move a won opportunity/);
});
