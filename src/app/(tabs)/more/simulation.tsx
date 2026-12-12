import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';

import { Slider } from '@/components/slider';
import { Button, ThemedText } from '@/components/themed';
import { Fonts, Spacing } from '@/constants/theme';
import {
  MOVING_BOX_NAME,
  useCategoryAverages,
  useHousehold,
  useMovingBox,
  useSaveMovingBox,
  useSaveSimulationParams,
  useSimulationParams,
  useUpdateAgreementNote,
} from '@/hooks/use-living-together';
import { useTheme } from '@/hooks/use-theme';
import {
  AVERAGE_CATEGORY_KEYS,
  AVERAGE_CATEGORY_LABELS,
  AVERAGE_MONTHS,
  computeSimulation,
  SPREADSHEET_DEFAULTS,
  type LivingTogetherParams,
  type SimulationResult,
} from '@/lib/living-together';
import { formatBRL, parseBRL } from '@/lib/money';

const SAVE_DELAY_MS = 600;

export default function SimulationScreen() {
  const theme = useTheme();
  const household = useHousehold();
  const averages = useCategoryAverages();
  const saved = useSimulationParams();
  const save = useSaveSimulationParams();

  // Rascunho local: a tela responde na hora e o banco é atualizado com um pequeno atraso.
  const [draft, setDraft] = useState<LivingTogetherParams | null>(null);
  const params = draft ?? saved.data;
  const householdId = household.data?.id;
  const { mutate: saveParams } = save;

  useEffect(() => {
    if (!draft || !householdId) return;
    const timer = setTimeout(() => saveParams({ householdId, params: draft }), SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draft, householdId, saveParams]);

  const error = household.error ?? averages.error ?? saved.error;
  if (error) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ThemedText color="expense" style={styles.centerText}>
          Não foi possível carregar a simulação: {error.message}
        </ThemedText>
        <Button
          title="Tentar de novo"
          onPress={() => {
            household.refetch();
            averages.refetch();
            saved.refetch();
          }}
        />
      </View>
    );
  }

  if (!params || !averages.data || !household.data) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.primary} />
      </View>
    );
  }

  const update = (patch: Partial<LivingTogetherParams>) => setDraft({ ...params, ...patch });
  const result = computeSimulation(params, averages.data);

  return (
    <ScrollView style={{ backgroundColor: theme.background }} contentContainerStyle={styles.content}>
      <Comparison result={result} />
      <SavingsGoal householdId={household.data.id} differenceCents={result.differenceCents} />
      <Statement result={result} />

      <Section title="Premissas">
        <View style={styles.sliderBlock}>
          <View style={styles.rowBetween}>
            <ThemedText>Dias por semana juntos hoje</ThemedText>
            <ThemedText style={styles.strong}>{params.daysTogether}</ThemedText>
          </View>
          <Slider
            value={params.daysTogether}
            min={0}
            max={7}
            step={1}
            onChange={(daysTogether) => update({ daysTogether })}
            accessibilityLabel="Dias por semana juntos hoje"
            accessibilityValueText={`${params.daysTogether} dias`}
          />
          <ThemedText variant="caption" color="textSecondary">
            Fator {result.factorLabel} consumo (14 ÷ (7 + dias juntos))
          </ThemedText>
        </View>

        <View style={styles.sliderBlock}>
          <View style={styles.rowBetween}>
            <ThemedText>Financiamento por pessoa</ThemedText>
            <ThemedText style={styles.strong}>{formatBRL(params.financingCents)}</ThemedText>
          </View>
          <Slider
            value={params.financingCents}
            min={0}
            max={Math.max(200000, params.financingCents)}
            step={1000}
            onChange={(financingCents) => update({ financingCents })}
            accessibilityLabel="Financiamento por pessoa"
            accessibilityValueText={formatBRL(params.financingCents)}
          />
        </View>

        <View style={styles.grid}>
          <MoneyInput
            label="Botijão de gás"
            value={params.gasCylinderCents}
            onCommit={(gasCylinderCents) => update({ gasCylinderCents })}
          />
          <IntegerInput
            label="Meses por botijão"
            value={params.monthsPerCylinder}
            min={1}
            onCommit={(monthsPerCylinder) => update({ monthsPerCylinder })}
          />
          <MoneyInput
            label="Internet"
            value={params.internetCents}
            onCommit={(internetCents) => update({ internetCents })}
          />
          <View style={styles.gridSpacer} />
          <IntegerInput label="Água (m³/mês)" value={params.waterM3} onCommit={(waterM3) => update({ waterM3 })} />
          <MoneyInput
            label="R$/m³"
            value={params.waterPricePerM3Cents}
            onCommit={(waterPricePerM3Cents) => update({ waterPricePerM3Cents })}
          />
          <IntegerInput
            label="Luz (kWh/mês)"
            value={params.electricityKwh}
            onCommit={(electricityKwh) => update({ electricityKwh })}
          />
          <MoneyInput
            label="R$/kWh"
            value={params.electricityPricePerKwhCents}
            onCommit={(electricityPricePerKwhCents) => update({ electricityPricePerKwhCents })}
          />
        </View>

        <View style={styles.rowBetween}>
          <ThemedText style={styles.flex}>Pai continua pagando água e luz</ThemedText>
          <Switch
            value={params.fatherPaysUtilities}
            onValueChange={(fatherPaysUtilities) => update({ fatherPaysUtilities })}
            trackColor={{ false: theme.track, true: theme.primary }}
            thumbColor="#FFFFFF"
            accessibilityLabel="Pai continua pagando água e luz"
          />
        </View>
      </Section>

      <Section title={`Gastos de hoje (média dos últimos ${AVERAGE_MONTHS} meses)`}>
        {AVERAGE_CATEGORY_KEYS.map((key) => {
          const override = params.overrides[key];
          return (
            <View key={key} style={styles.overrideRow}>
              <View style={styles.flex}>
                <ThemedText>{AVERAGE_CATEGORY_LABELS[key]}</ThemedText>
                <ThemedText variant="caption" color="textSecondary">
                  Média real: {formatBRL(averages.data[key])}
                </ThemedText>
              </View>
              <View style={styles.overrideInput}>
                <MoneyInput
                  label="Usar outro valor"
                  value={override}
                  placeholder="média"
                  onCommit={(value) => update({ overrides: { ...params.overrides, [key]: value } })}
                />
              </View>
            </View>
          );
        })}
        <ThemedText variant="caption" color="textSecondary">
          Deixe em branco para usar a média dos seus lançamentos (sem os de Casal).
        </ThemedText>
      </Section>

      <AgreementNote householdId={household.data.id} note={household.data.agreementNote} />

      <Button title="Voltar ao padrão da planilha" variant="link" onPress={() => setDraft(SPREADSHEET_DEFAULTS)} />
      {save.isError ? (
        <ThemedText variant="caption" color="expense" style={styles.centerText}>
          Não foi possível salvar as premissas: {save.error.message}
        </ThemedText>
      ) : null}
    </ScrollView>
  );
}

function Comparison({ result }: { result: SimulationResult }) {
  const theme = useTheme();
  const more = result.differenceCents >= 0;
  return (
    <View style={[styles.card, { backgroundColor: theme.surface }]}>
      <View style={styles.comparisonRow}>
        <View style={styles.flex}>
          <ThemedText variant="caption" color="textSecondary">
            Hoje
          </ThemedText>
          <ThemedText style={styles.comparisonValue}>{formatBRL(result.todayTotalCents)}</ThemedText>
        </View>
        <View style={[styles.flex, styles.alignEnd]}>
          <ThemedText variant="caption" color="textSecondary">
            Morando juntos
          </ThemedText>
          <ThemedText style={styles.comparisonValue}>{formatBRL(result.togetherTotalCents)}</ThemedText>
        </View>
      </View>
      <View style={[styles.divider, { backgroundColor: theme.border }]} />
      <ThemedText variant="display" style={{ color: more ? theme.text : theme.income }}>
        {formatBRL(Math.abs(result.differenceCents))} por mês
      </ThemedText>
      <ThemedText color="textSecondary">{more ? 'a mais morando juntos' : 'a menos morando juntos'}</ThemedText>
    </View>
  );
}

function SavingsGoal({ householdId, differenceCents }: { householdId: string; differenceCents: number }) {
  const theme = useTheme();
  const box = useMovingBox();
  const saveBox = useSaveMovingBox();

  if (differenceCents <= 0) {
    return (
      <View style={[styles.goal, { borderColor: theme.primary }]}>
        <ThemedText>Morar juntos não aumenta seus gastos mensais nessa simulação.</ThemedText>
      </View>
    );
  }

  const existing = box.data ?? null;
  const upToDate = existing?.monthlyTargetCents === differenceCents;

  return (
    <View style={[styles.goal, { borderColor: theme.primary }]}>
      <ThemedText style={styles.strong}>
        Meta: guardar {formatBRL(differenceCents)}/mês na caixinha antes da mudança
      </ThemedText>
      {existing ? (
        <ThemedText variant="caption" color="textSecondary">
          Caixinha {MOVING_BOX_NAME}: meta atual de {formatBRL(existing.monthlyTargetCents)}/mês.
        </ThemedText>
      ) : null}
      <Button
        title={
          upToDate
            ? 'Caixinha em dia com a simulação'
            : existing
              ? 'Atualizar meta da caixinha'
              : `Criar caixinha "${MOVING_BOX_NAME}"`
        }
        disabled={upToDate || box.isLoading}
        loading={saveBox.isPending}
        onPress={() =>
          saveBox.mutate({ householdId, existingId: existing?.id ?? null, monthlyTargetCents: differenceCents })
        }
      />
      {saveBox.isError ? (
        <ThemedText variant="caption" color="expense">
          Não foi possível salvar a caixinha: {saveBox.error.message}
        </ThemedText>
      ) : null}
    </View>
  );
}

/** Tabela linha a linha no estilo extrato. */
function Statement({ result }: { result: SimulationResult }) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.surface }]}>
      <View style={[styles.statementRow, styles.statementHeader, { borderBottomColor: theme.text }]}>
        <ThemedText variant="caption" color="textSecondary" style={styles.itemCol}>
          ITEM
        </ThemedText>
        <ThemedText variant="caption" color="textSecondary" style={styles.valueCol}>
          HOJE
        </ThemedText>
        <ThemedText variant="caption" color="textSecondary" style={styles.valueCol}>
          CASA TODA
        </ThemedText>
        <ThemedText variant="caption" color="textSecondary" style={styles.valueCol}>
          SUA PARTE
        </ThemedText>
      </View>
      {result.rows.map((row) => (
        <View key={row.key} style={[styles.statementRow, styles.dashed, { borderBottomColor: theme.border }]}>
          <View style={styles.itemCol}>
            <ThemedText style={styles.statementText}>{row.label}</ThemedText>
            {row.note ? (
              <ThemedText variant="caption" color="textSecondary">
                {row.note}
              </ThemedText>
            ) : null}
          </View>
          <Amount cents={row.todayCents} />
          <Amount cents={row.householdCents} />
          <Amount cents={row.shareCents} strong />
        </View>
      ))}
      <View style={[styles.statementRow, styles.totalRow, { borderTopColor: theme.text }]}>
        <ThemedText style={[styles.itemCol, styles.statementText, styles.strong]}>Total</ThemedText>
        <Amount cents={result.todayTotalCents} strong />
        <ThemedText style={styles.valueCol} />
        <Amount cents={result.togetherTotalCents} strong />
      </View>
    </View>
  );
}

function Amount({ cents, strong }: { cents: number; strong?: boolean }) {
  return (
    <ThemedText
      color={cents === 0 ? 'textSecondary' : 'text'}
      style={[styles.valueCol, styles.statementText, styles.amount, strong && styles.strong]}>
      {cents === 0 ? '–' : formatBRL(cents)}
    </ThemedText>
  );
}

function AgreementNote({ householdId, note }: { householdId: string; note: string }) {
  const theme = useTheme();
  const updateNote = useUpdateAgreementNote();
  const [text, setText] = useState(note);

  return (
    <Section title="Combinado do casal">
      <TextInput
        multiline
        value={text}
        onChangeText={setText}
        onBlur={() => {
          const trimmed = text.trim();
          if (trimmed !== note) updateNote.mutate({ householdId, note: trimmed });
        }}
        accessibilityLabel="Combinado do casal"
        placeholderTextColor={theme.textSecondary}
        style={[
          styles.note,
          { color: theme.text, backgroundColor: theme.surface, borderLeftColor: theme.primary },
        ]}
      />
      <ThemedText variant="caption" color={updateNote.isError ? 'expense' : 'textSecondary'}>
        {updateNote.isError
          ? `Não foi possível salvar: ${updateNote.error.message}`
          : updateNote.isPending
            ? 'Salvando…'
            : 'Vale para os dois. Toque para editar.'}
      </ThemedText>
    </Section>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <ThemedText variant="subtitle">{title}</ThemedText>
      {children}
    </View>
  );
}

function InputShell({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <View style={styles.inputShell}>
      <ThemedText variant="caption" color="textSecondary">
        {label}
      </ThemedText>
      {children}
      {error ? (
        <ThemedText variant="caption" color="expense">
          {error}
        </ThemedText>
      ) : null}
    </View>
  );
}

/** Campo em reais. Valida e grava ao sair do campo; vazio = null (só quando `value` aceita null). */
function MoneyInput<T extends number | null>({
  label,
  value,
  placeholder,
  onCommit,
}: {
  label: string;
  value: T;
  placeholder?: string;
  onCommit: (value: T) => void;
}) {
  const theme = useTheme();
  const nullable = placeholder !== undefined;
  const format = (v: number | null) => (v === null ? '' : formatBRL(v).replace('R$ ', ''));
  const [text, setText] = useState(() => format(value));
  const [error, setError] = useState<string>();
  const [lastValue, setLastValue] = useState(value);

  // Valor trocado por fora (ex.: "Voltar ao padrão da planilha").
  if (value !== lastValue) {
    setLastValue(value);
    setText(format(value));
    setError(undefined);
  }

  const commit = () => {
    if (text.trim() === '' && nullable) {
      setError(undefined);
      if (value !== null) onCommit(null as T);
      return;
    }
    const cents = parseBRL(text);
    if (cents === null || cents < 0) {
      setError('Valor inválido');
      return;
    }
    setError(undefined);
    setText(format(cents));
    if (cents !== value) onCommit(cents as T);
  };

  return (
    <InputShell label={label} error={error}>
      <View style={[styles.inputBox, { backgroundColor: theme.surface, borderColor: error ? theme.expense : theme.border }]}>
        <ThemedText color="textSecondary">R$</ThemedText>
        <TextInput
          value={text}
          onChangeText={setText}
          onBlur={commit}
          onSubmitEditing={commit}
          keyboardType="decimal-pad"
          placeholder={placeholder}
          placeholderTextColor={theme.textSecondary}
          accessibilityLabel={label}
          style={[styles.input, { color: theme.text }]}
        />
      </View>
    </InputShell>
  );
}

function IntegerInput({
  label,
  value,
  min = 0,
  onCommit,
}: {
  label: string;
  value: number;
  min?: number;
  onCommit: (value: number) => void;
}) {
  const theme = useTheme();
  const [text, setText] = useState(String(value));
  const [error, setError] = useState<string>();
  const [lastValue, setLastValue] = useState(value);

  if (value !== lastValue) {
    setLastValue(value);
    setText(String(value));
    setError(undefined);
  }

  const commit = () => {
    const trimmed = text.trim();
    const parsed = /^\d+$/.test(trimmed) ? Number(trimmed) : NaN;
    if (!Number.isSafeInteger(parsed) || parsed < min) {
      setError(min > 0 ? `Mínimo ${min}` : 'Número inteiro');
      return;
    }
    setError(undefined);
    if (parsed !== value) onCommit(parsed);
  };

  return (
    <InputShell label={label} error={error}>
      <View style={[styles.inputBox, { backgroundColor: theme.surface, borderColor: error ? theme.expense : theme.border }]}>
        <TextInput
          value={text}
          onChangeText={setText}
          onBlur={commit}
          onSubmitEditing={commit}
          keyboardType="number-pad"
          accessibilityLabel={label}
          style={[styles.input, { color: theme.text }]}
        />
      </View>
    </InputShell>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.md, gap: Spacing.lg, paddingBottom: Spacing.xl * 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.lg, gap: Spacing.md },
  centerText: { textAlign: 'center' },
  flex: { flex: 1 },
  alignEnd: { alignItems: 'flex-end' },
  strong: { fontWeight: '600' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.md },
  card: { borderRadius: 16, padding: Spacing.md, gap: Spacing.xs },
  comparisonRow: { flexDirection: 'row', gap: Spacing.md },
  comparisonValue: { fontSize: 20, lineHeight: 26, fontFamily: Fonts.displayRegular, fontVariant: ['tabular-nums'] },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: Spacing.sm },
  goal: { borderWidth: 1.5, borderRadius: 16, padding: Spacing.md, gap: Spacing.sm },
  statementRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 10, gap: 4 },
  statementHeader: { borderBottomWidth: 1, paddingTop: 0 },
  dashed: { borderBottomWidth: 1, borderStyle: 'dashed' },
  totalRow: { borderTopWidth: 1.5, marginTop: -1 },
  itemCol: { flex: 1.25 },
  valueCol: { flex: 1, textAlign: 'right' },
  statementText: { fontSize: 13, lineHeight: 18 },
  amount: { fontVariant: ['tabular-nums'] },
  section: { gap: Spacing.md },
  sliderBlock: { gap: Spacing.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md },
  gridSpacer: { flexBasis: '45%', flexGrow: 1 },
  inputShell: { flexBasis: '45%', flexGrow: 1, gap: Spacing.xs },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  input: { flex: 1, fontSize: 16, paddingVertical: 10 },
  overrideRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  overrideInput: { width: 150 },
  note: {
    borderLeftWidth: 4,
    borderRadius: 10,
    padding: Spacing.md,
    fontSize: 16,
    lineHeight: 22,
    fontFamily: Fonts.displayRegular,
    minHeight: 80,
    textAlignVertical: 'top',
  },
});
