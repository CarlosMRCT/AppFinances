import { useState } from 'react';

import {
  Avatar,
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  Money,
  ProgressBar,
  Row,
  RowList,
  Screen,
  Section,
  Segmented,
  Sheet,
  Text,
  useToast,
} from '@/components/ui';
import { COUPLE, useHousehold } from '@/lib/household';

/**
 * Vitrine dos componentes base. Só existe em desenvolvimento (/componentes).
 * Os valores abaixo são exemplos fixos para conferir o visual, não dados reais.
 */
export function ComponentsShowcase() {
  const { members } = useHousehold();
  const [cadu, clara] = [members[0] ?? COUPLE, members[1] ?? COUPLE];
  const [view, setView] = useState('casal');
  const [filter, setFilter] = useState('todos');
  const [open, setOpen] = useState(false);
  const { toast } = useToast();

  return (
    <Screen title="Componentes" className="pb-16">
      <Section label="Texto">
        <Text variant="display">Display</Text>
        <Text variant="title" as="p">Título de tela</Text>
        <Text>Corpo em IBM Plex Sans, para todo o resto.</Text>
        <Text variant="caption">Legenda em texto secundário.</Text>
      </Section>

      <Section label="Money">
        <Money cents={1234567} size="display" tone="neutral" />
        <div className="flex flex-col items-end gap-1">
          <Money cents={512000} signed />
          <Money cents={-8990} />
          <Money cents={-15000} tone="planned" />
          <Money cents={0} />
        </div>
      </Section>

      <Section label="Extrato (Row)">
        <RowList>
          <Row
            leading={<Avatar person={cadu} decorative />}
            title="Salário"
            subtitle="05/12 · Conta corrente"
            trailing={<Money cents={512000} signed />}
          />
          <Row
            leading={<Avatar person={clara} decorative />}
            title="Mercado"
            subtitle="08/12 · Cartão · Alimentação"
            trailing={<Money cents={-23450} />}
            trailingCaption="3/10"
          />
          <Row
            leading={<Avatar person={COUPLE} decorative />}
            title="Aluguel"
            subtitle="10/12 · Fixo"
            trailing={<Money cents={-180000} tone="planned" />}
            trailingCaption="previsto"
          />
        </RowList>
      </Section>

      <Section label="Botões">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Lançar</Button>
          <Button variant="secondary">Importar extrato</Button>
          <Button variant="text">Ver tudo</Button>
          <Button loading>Salvar</Button>
        </div>
      </Section>

      <Section label="Segmented e Chip">
        <Segmented
          label="Visão"
          value={view}
          onChange={setView}
          options={[...members, COUPLE].map((p) => ({
            value: p.slug,
            label: p.name,
            leading: <Avatar person={p} size="xs" decorative />,
          }))}
        />
        <div className="flex gap-2 overflow-x-auto">
          {['todos', 'pix', 'crédito', 'débito'].map((f) => (
            <Chip key={f} selected={filter === f} onClick={() => setFilter(f)}>
              {f}
            </Chip>
          ))}
        </div>
      </Section>

      <Section label="ProgressBar">
        <Card className="flex flex-col gap-5">
          <ProgressBar label="Alimentação" value={42000} committed={61000} max={100000} />
          <ProgressBar label="Lazer" value={27000} committed={31000} max={30000} />
          <ProgressBar label="Transporte" value={35000} max={30000} />
          <ProgressBar label="Presentes" value={8000} max={0} />
        </Card>
      </Section>

      <Section label="Campo">
        <Field label="Descrição" placeholder="Ex.: mercado" />
        <Field label="Valor" inputMode="decimal" error="Informe um valor maior que zero." />
      </Section>

      <Section label="Estado vazio">
        <EmptyState>Nenhuma compra no cartão em dezembro.</EmptyState>
      </Section>

      <Section label="Sheet e Toast">
        <div className="flex gap-3">
          <Button variant="secondary" onClick={() => setOpen(true)}>
            Abrir gaveta
          </Button>
          <Button variant="secondary" onClick={() => toast('Lançamento salvo.')}>
            Mostrar aviso
          </Button>
        </div>
        <Sheet open={open} onOpenChange={setOpen} title="Gaveta" description="No celular sobe de baixo; no desktop é um diálogo.">
          <Button block onClick={() => setOpen(false)}>
            Fechar
          </Button>
        </Sheet>
      </Section>
    </Screen>
  );
}
