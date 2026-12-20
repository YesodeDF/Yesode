import React, { useState } from 'react';
import { ArrowRight, BellRing, BarChart3, Clock, PackageCheck } from 'lucide-react';
import type { GelaiOpsOrder } from '../gelaiProposalData';

interface GelaiOpsDemoProps {
  orders: GelaiOpsOrder[];
  onAdvanceOrder: (orderId: string) => void;
}

const STATUS_LABELS: Record<GelaiOpsOrder['status'], string> = {
  recebido: 'Recebido',
  preparo: 'Em preparo',
  entrega: 'Em entrega',
  concluido: 'Concluído',
};

export const GelaiOpsDemo: React.FC<GelaiOpsDemoProps> = ({ orders, onAdvanceOrder }) => {
  const [campaignTriggered, setCampaignTriggered] = useState(false);

  const totalRevenue = orders.reduce((acc, o) => acc + o.total, 0);

  return (
    <div className="ys-gelai-ops">
      <div className="ys-gelai-ops__kpis">
        <div className="ys-gelai-ops__kpi">
          <span>Pedidos no turno</span>
          <strong>{orders.length}</strong>
        </div>
        <div className="ys-gelai-ops__kpi">
          <span>Faturamento simulado</span>
          <strong>
            {totalRevenue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
          </strong>
        </div>
        <div className="ys-gelai-ops__kpi">
          <span>Sabor líder</span>
          <strong>Açaí c/ Nutella</strong>
        </div>
        <div className="ys-gelai-ops__kpi">
          <span>Horário de pico</span>
          <strong>14h – 17h</strong>
        </div>
      </div>

      <div className="ys-gelai-ops__grid">
        <div className="ys-gelai-ops__panel">
          <div className="ys-gelai-ops__panel-head">
            <h4>
              <PackageCheck size={16} aria-hidden="true" /> Fila de Produção & Entrega
            </h4>
            <span>Clique para avançar o status do pedido</span>
          </div>

          <div className="ys-gelai-ops__orders">
            {orders.map((order) => (
              <div key={order.id} className="ys-gelai-ops__order">
                <div className="ys-gelai-ops__order-info">
                  <div className="ys-gelai-ops__order-top">
                    <strong>
                      {order.id} · {order.customer}
                    </strong>
                    <span className="ys-gelai-ops__channel">{order.channel}</span>
                  </div>
                  <p>{order.itemsSummary}</p>
                  <small>
                    <Clock size={11} aria-hidden="true" /> {order.time} · {order.neighborhood} ·{' '}
                    {order.total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                  </small>
                </div>

                <div className="ys-gelai-ops__order-actions">
                  <span className={`ys-gelai-status is-${order.status}`}>
                    {STATUS_LABELS[order.status]}
                  </span>
                  {order.status !== 'concluido' && (
                    <button
                      type="button"
                      className="ys-gelai-advance-btn"
                      onClick={() => onAdvanceOrder(order.id)}
                    >
                      Avançar <ArrowRight size={13} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="ys-gelai-ops__panel">
          <div className="ys-gelai-ops__panel-head">
            <h4>
              <BarChart3 size={16} aria-hidden="true" /> Inteligência & Recompra (Fase 4)
            </h4>
          </div>

          <div className="ys-gelai-ops__bars">
            {[
              { label: 'Açaí c/ Nutella', pct: 86 },
              { label: 'Tradicional na Garrafa', pct: 72 },
              { label: 'Açaí c/ Ovomaltine', pct: 58 },
              { label: 'Chocolate Quente Gourmet', pct: 44 },
            ].map((row) => (
              <div key={row.label} className="ys-gelai-ops__bar-row">
                <div>
                  <span>{row.label}</span>
                  <span>{row.pct}%</span>
                </div>
                <div className="ys-gelai-ops__bar-track">
                  <div className="ys-gelai-ops__bar-fill" style={{ width: `${row.pct}%` }} />
                </div>
              </div>
            ))}
          </div>

          <div className="ys-gelai-ops__repurchase">
            <p>
              <strong>Recompra inteligente:</strong> clientes que compraram há 15 dias podem receber
              automaticamente um cupom sazonal no WhatsApp.
            </p>
            <button
              type="button"
              className="ys-gelai-repurchase-btn"
              onClick={() => setCampaignTriggered(true)}
            >
              <BellRing size={14} aria-hidden="true" />{' '}
              {campaignTriggered
                ? 'Campanha simulada para 34 clientes recorrentes!'
                : 'Simular Disparo de Recompra'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
