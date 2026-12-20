import React, { useRef, useState } from 'react';
import { ExternalLink, MessageSquare, Send, UserCheck } from 'lucide-react';
import {
  GELAI_WHATSAPP_DISPLAY,
  GELAI_WHATSAPP_NUMBER,
  GELAI_WHATSAPP_SCENARIOS,
} from '../gelaiProposalData';

interface ChatMessage {
  id: string;
  sender: 'customer' | 'bot';
  text: string;
  time: string;
}

export const GelaiWhatsAppDemo: React.FC = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'init-1',
      sender: 'bot',
      text: 'Olá! Eu sou o assistente automático do Gelaí. Escolha uma simulação abaixo ou digite uma pergunta para ver como respondemos em segundos.',
      time: '14:00',
    },
  ]);
  const [customText, setCustomText] = useState('');
  const nextMsgIdRef = useRef(1);

  const appendScenario = (userMessage: string, botReplies: string[]) => {
    const seq = nextMsgIdRef.current++;
    const now = `14:${String((seq % 50) + 10).padStart(2, '0')}`;
    const uid = `msg-${seq}`;
    const next: ChatMessage[] = [
      { id: `${uid}-u`, sender: 'customer', text: userMessage, time: now },
      ...botReplies.map((reply, idx) => ({
        id: `${uid}-b-${idx}`,
        sender: 'bot' as const,
        text: reply,
        time: now,
      })),
    ];
    setMessages((prev) => [...prev, ...next]);
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = customText.trim();
    if (!text) return;
    setCustomText('');

    const lower = text.toLowerCase();
    if (lower.includes('entrega') || lower.includes('bairro') || lower.includes('frete')) {
      appendScenario(text, GELAI_WHATSAPP_SCENARIOS[1].botReplies);
    } else if (lower.includes('festa') || lower.includes('atacado') || lower.includes('evento')) {
      appendScenario(text, GELAI_WHATSAPP_SCENARIOS[3].botReplies);
    } else if (lower.includes('quero') || lower.includes('pedir') || lower.includes('garrafa')) {
      appendScenario(text, GELAI_WHATSAPP_SCENARIOS[2].botReplies);
    } else {
      appendScenario(text, GELAI_WHATSAPP_SCENARIOS[0].botReplies);
    }
  };

  return (
    <div className="ys-gelai-wa">
      <div className="ys-gelai-wa__sidebar">
        <span className="ys-gelai-wa__eyebrow">
          <MessageSquare size={14} aria-hidden="true" /> Fluxos Automatizados
        </span>
        <h4>O que a automação resolve no dia a dia:</h4>
        <ul className="ys-gelai-wa__benefits">
          <li>Responde sabores disponíveis e preços na hora</li>
          <li>Calcula taxa por bairro de Hortolândia e região</li>
          <li>Registra o pedido estruturado antes de chegar na produção</li>
          <li>Transfere encomendas de festas e revenda para atendimento humano</li>
        </ul>

        <div className="ys-gelai-wa__prompts">
          <span>Clique para simular uma conversa:</span>
          {GELAI_WHATSAPP_SCENARIOS.map((sc) => (
            <button
              key={sc.id}
              type="button"
              className="ys-gelai-wa__prompt-btn"
              onClick={() => appendScenario(sc.userMessage, sc.botReplies)}
            >
              {sc.label}
            </button>
          ))}
        </div>

        <a
          href={`https://wa.me/${GELAI_WHATSAPP_NUMBER}`}
          target="_blank"
          rel="noopener noreferrer"
          className="ys-gelai-wa-link"
        >
          <span>WhatsApp oficial Gelaí: {GELAI_WHATSAPP_DISPLAY}</span>
          <ExternalLink size={13} aria-hidden="true" />
        </a>
      </div>

      <div className="ys-gelai-wa__phone" aria-label="Simulador de conversa WhatsApp">
        <div className="ys-gelai-wa__phone-header">
          <div>
            <strong>Gelaí · Açaí na Garrafa</strong>
            <span>Atendimento automático + humano</span>
          </div>
          <span className="ys-gelai-wa__online">
            <UserCheck size={13} aria-hidden="true" /> Online
          </span>
        </div>

        <div className="ys-gelai-wa__messages">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`ys-gelai-wa__bubble ${m.sender === 'customer' ? 'is-user' : 'is-bot'}`}
            >
              <p>{m.text}</p>
              <span>{m.time}</span>
            </div>
          ))}
        </div>

        <form className="ys-gelai-wa__input" onSubmit={handleCustomSubmit}>
          <input
            type="text"
            placeholder="Digite algo como: entrega no centro?"
            value={customText}
            onChange={(e) => setCustomText(e.target.value)}
          />
          <button type="submit" aria-label="Enviar mensagem simulada">
            <Send size={15} />
          </button>
        </form>
      </div>
    </div>
  );
};
