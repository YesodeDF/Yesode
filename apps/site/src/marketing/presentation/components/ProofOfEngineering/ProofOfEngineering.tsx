import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArchitectureDiagram,
  Container,
  EditorialHeading,
  Reveal,
  Section,
  type ArchitectureNode,
} from '@/design-system';
import './ProofOfEngineering.css';

const NODE_COORDS: Record<string, { x: number; y: number }> = {
  crm: { x: 86, y: 54 },
  erp: { x: 86, y: 148 },
  whatsapp: { x: 86, y: 242 },
  finance: { x: 454, y: 54 },
  inventory: { x: 454, y: 148 },
  analytics: { x: 454, y: 242 },
};

export const ProofOfEngineering: React.FC = () => {
  const { t } = useTranslation();
  const rawNodes = t('visual_v2.arch_diagram.nodes', { returnObjects: true }) as Array<{
    id: string;
    label: string;
    sublabel: string;
    eyebrow: string;
    title: string;
    description: string;
    guarantees: string[];
  }>;

  const nodes: ArchitectureNode[] = Array.isArray(rawNodes)
    ? rawNodes.map((n) => ({
        ...n,
        x: NODE_COORDS[n.id]?.x ?? 86,
        y: NODE_COORDS[n.id]?.y ?? 148,
      }))
    : [];

  return (
    <Section surface="navy" id="proof" ariaLabel={t('proof.eyebrow')}>
      <Container>
        <EditorialHeading
          index="04"
          eyebrow={t('proof.eyebrow')}
          title={
            <>
              {t('proof.title')}
              <span className="ys-accent-highlight">{t('proof.title_highlight')}</span>
              {t('proof.title_suffix')}
            </>
          }
          subtitle={t('proof.subtitle')}
        />

        <Reveal className="ys-v2-proof__diagram">
          <ArchitectureDiagram
            nodes={nodes}
            coreTitle={t('visual_v2.arch_diagram.core_title')}
            coreSubtitle={t('visual_v2.arch_diagram.core_subtitle')}
            disclaimer={t('visual_v2.arch_diagram.disclaimer')}
          />
        </Reveal>
      </Container>
    </Section>
  );
};
