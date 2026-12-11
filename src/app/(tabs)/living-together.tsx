import Slider from '@react-native-community/slider';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import {
  CategoriesSheet,
  GOAL_BOX_NAME,
  GoalSheet,
  OverrideSheet,
} from '@/components/living-together-sheets';
import { Button, Card, EmptyState, Screen, Section, Text } from '@/components/ui';
import { useHousehold } from '@/hooks/use-household';
import { useLivingTogether } from '@/hooks/use-living-together';
import { useSavingsOverview } from '@/hooks/use-savings';
import {
  computeSimulation,
  DEFAULT_NOTE,
  formatFactor,
  formatHundredths,
  LIMITS,
  parseHundredths,
  resetPremises,
  type BaselineKey,
  type SimulationParams,
  type SimulationResult,
  type SimulationRow,
} from '@/lib/living-together';
import { formatBRL, parseBRL } from '@/lib/money';
import { formatMonthShort, type MonthKey } from '@/lib/month';
import { colors, radius, space, type } from '@/theme';

/**
 * Morar juntos: a simulação da planilha. Os números são recalculados a cada mudança
 * nas premissas; o "hoje" de Mercado, Comida fora e Casa é a média real dos lançamentos.
 */
export default function LivingTogetherScreen() {
  const { householdId } = useHousehold();
  const sim = useLivingTogether(householdId);

  if (!householdId || sim.isPending) {
    return (
      <Screen title="Morar juntos">
        <ActivityIndicator color={colors.forest} style={styles.loading} />
      </Screen>
    );
  }

  if (sim.isError || !sim.params || !sim.baseline.data || !sim.groups) {
    return (
      <Screen title="Morar juntos">
        <EmptyState actionLabel="Tentar de novo" onAction={sim.refetch}>
          Não deu para carregar a simulação. Confira a conexão.
        </EmptyState>
      </Screen>
    );
  }

  return (
    <Simulation
      params={sim.params}
      update={sim.update}
      baselineLines={sim.baseline.data.lines}
      baselineMonths={sim.baseline.data.months}
      groups={sim.groups}
      categories={sim.categories}
      saveError={sim.saveError}
      retrySave={sim.retrySave}
    />
  );
}

type SimulationProps = {
  params: SimulationParams;
  update: ReturnType<typeof useLivingTogether>['update'];
  baselineLines: Record<BaselineKey, number>;
  baselineMonths: MonthKey[];
  groups: Record<BaselineKey, string[]>;
  categories: ReturnType<typeof useLivingTogether>['categories'];
  saveError: boolean;
  retrySave: () => void;
};

function Simulation({
  params,
  update,
  baselineLines,
  baselineMonths,
  groups,
  categories,
  saveError,
  retrySave,
}: SimulationProps) {
  const result = computeSimulation(params, baselineLines);
  const [override, setOverride] = useState<{ key: BaselineKey | null; formKey: number }>({ key: null, formKey: 0 });
  const [categoriesOpen, setCategoriesOpen] = useState({ open: false, formKey: 0 });

  const set = <K extends keyof SimulationParams>(field: K, value: SimulationParams[K]) =>
    update((current) => ({ ...current, [field]: value }));

  return (
    <Screen title="Morar juntos">
      <Comparison result={result} />
      <Goal differenceCents={result.differenceCents} />

      {saveError ? (
        <EmptyState actionLabel="Tentar de novo" onAction={retrySave}>
          A última mudança não foi salva. Os números abaixo já estão atualizados.
        </EmptyState>
      ) : null}

      <Premises params={params} set={set} onReset={() => update(resetPremises)} />

      <Section
        title="Linha a linha"
        right={
          <Button
            variant="text"
            title="Categorias"
            onPress={() => setCategoriesOpen((s) => ({ open: true, formKey: s.formKey + 1 }))}
          />
        }>
        <Text variant="caption" color="inkSoft">
          {averageCaption(baselineMonths)}
        </Text>
        <StatementTable result={result} onPressRow={(key) => setOverride((s) => ({ key, formKey: s.formKey + 1 }))} />
      </Section>

      <CoupleNote note={params.note} onChange={(note) => set('note', note)} />

      <OverrideSheet
        target={
          override.key
            ? { key: override.key, averageCents: baselineLines[override.key], overrideCents: params.overrides[override.key] }
            : null
        }
        formKey={override.formKey}
        onSave={(key, cents) => update((current) => ({ ...current, overrides: { ...current.overrides, [key]: cents } }))}
        onClose={() => setOverride((s) => ({ ...s, key: null }))}
      />
      <CategoriesSheet
        open={categoriesOpen.open}
        formKey={categoriesOpen.formKey}
        categories={categories}
        selected={groups}
        onSave={(selected) => set('categoryIds', selected)}
        onClose={() => setCategoriesOpen((s) => ({ ...s, open: false }))}
      />
    </Screen>
  );
}

function averageCaption(months: MonthKey[]): string {
  if (months.length === 0) {
    return 'Ainda não há meses fechados com lançamentos: Mercado, Comida fora e Casa ficam zerados até lá. Toque na linha para digitar um valor.';
  }
  const names = months.map(formatMonthShort);
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
  return `Hoje = média real dos seus gastos em ${list}. Toque em Mercado, Comida fora ou Casa para ajustar.`;
}

// ---------------------------------------------------------------------------
// Comparativo
// ---------------------------------------------------------------------------

function Comparison({ result }: { result: SimulationResult }) {
  const diff = result.differenceCents;
  const sign = diff > 0 ? '+ ' : diff < 0 ? '- ' : '';
  return (
    <View style={styles.comparison}>
      <View style={styles.comparisonRow}>
        <View style={styles.comparisonCell}>
          <Text variant="label" color="inkSoft">
            Hoje
          </Text>
          <Text variant="money" style={styles.comparisonValue}>
            {formatBRL(result.todayTotalCents)}
          </Text>
        </View>
        <View style={styles.comparisonCell}>
          <Text variant="label" color="inkSoft">
            Morando juntos
          </Text>
          <Text variant="money" style={styles.comparisonValue}>
            {formatBRL(result.shareTotalCents)}
          </Text>
        </View>
      </View>
      <View>
        <Text
          variant="display"
          color={diff > 0 ? 'terracotta' : diff < 0 ? 'forest' : 'ink'}
          style={styles.tabular}
          accessibilityLabel={`Diferença: ${sign}${formatBRL(Math.abs(diff))} por mês`}>
          {`${sign}${formatBRL(Math.abs(diff))}`}
          <Text variant="title" color="inkSoft">
            {' por mês'}
          </Text>
        </Text>
        <Text variant="caption" color="inkSoft">
          {diff > 0
            ? 'É quanto a sua parte morando juntos passa do que você gasta hoje.'
            : diff < 0
              ? 'Morando juntos, a sua parte fica abaixo do que você gasta hoje.'
              : 'A sua parte morando juntos fica igual ao que você gasta hoje.'}
        </Text>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Meta na caixinha
// ---------------------------------------------------------------------------

function Goal({ differenceCents }: { differenceCents: number }) {
  const { me } = useHousehold();
  const savings = useSavingsOverview();
  const [sheet, setSheet] = useState({ open: false, formKey: 0 });

  if (differenceCents <= 0) return null;

  const existing =
    savings.data?.boxes.find(
      (b) => b.owner_id === me.id && b.name.trim().toLocaleLowerCase('pt-BR') === GOAL_BOX_NAME.toLocaleLowerCase('pt-BR'),
    ) ?? null;

  return (
    <Card tone="sand" style={styles.goal}>
      <Text variant="heading">{`Guardar ${formatBRL(differenceCents)}/mês na caixinha antes da mudança`}</Text>
      <Button
        variant="secondary"
        size="small"
        title={existing ? 'Atualizar meta da caixinha' : 'Criar caixinha com essa meta'}
        disabled={savings.isPending}
        onPress={() => setSheet((s) => ({ open: true, formKey: s.formKey + 1 }))}
        style={styles.goalButton}
      />
      <GoalSheet
        open={sheet.open}
        formKey={sheet.formKey}
        monthlyCents={differenceCents}
        existing={existing}
        onClose={() => setSheet((s) => ({ ...s, open: false }))}
      />
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Premissas
// ---------------------------------------------------------------------------

type SetField = <K extends keyof SimulationParams>(field: K, value: SimulationParams[K]) => void;

function Premises({ params, set, onReset }: { params: SimulationParams; set: SetField; onReset: () => void }) {
  const days = params.daysTogether;
  return (
    <Section title="Premissas">
      <Card flush>
        <SliderField
          label="Dias por semana juntos hoje"
          valueLabel={days === 0 ? 'nenhum' : days === 1 ? '1 dia' : `${days} dias`}
          caption={`Fator ${formatFactor(days)}`}
          minLabel="0"
          maxLabel="7"
          value={days}
          min={LIMITS.days.min}
          max={LIMITS.days.max}
          step={1}
          onChange={(v) => set('daysTogether', v)}
        />
        <SliderField
          label="Financiamento por pessoa"
          valueLabel={formatBRL(params.financingCents)}
          caption={`Parcela da casa: ${formatBRL(params.financingCents * 2)}`}
          minLabel={formatBRL(LIMITS.financing.min)}
          maxLabel={formatBRL(LIMITS.financing.max)}
          value={params.financingCents}
          min={LIMITS.financing.min}
          max={LIMITS.financing.max}
          step={LIMITS.financing.step}
          onChange={(v) => set('financingCents', v)}
        />
        <PremiseInput
          label="Botijão de gás"
          unit="R$"
          kind="money"
          value={params.gasBottleCents}
          onChange={(v) => set('gasBottleCents', v)}
        />
        <PremiseInput
          label="Meses por botijão"
          kind="integer"
          min={LIMITS.monthsPerBottle.min}
          max={LIMITS.monthsPerBottle.max}
          value={params.monthsPerBottle}
          onChange={(v) => set('monthsPerBottle', v)}
        />
        <PremiseInput
          label="Internet"
          unit="R$"
          kind="money"
          value={params.internetCents}
          onChange={(v) => set('internetCents', v)}
        />
        <PremiseInput
          label="Água por mês"
          unit="m³"
          kind="hundredths"
          value={params.waterM3Hundredths}
          onChange={(v) => set('waterM3Hundredths', v)}
        />
        <PremiseInput
          label="Preço da água por m³"
          unit="R$"
          kind="money"
          value={params.waterPriceCents}
          onChange={(v) => set('waterPriceCents', v)}
        />
        <PremiseInput
          label="Luz por mês"
          unit="kWh"
          kind="integer"
          min={0}
          max={100_000}
          value={params.powerKwh}
          onChange={(v) => set('powerKwh', v)}
        />
        <PremiseInput
          label="Preço da luz por kWh"
          unit="R$"
          kind="money"
          value={params.powerPriceCents}
          onChange={(v) => set('powerPriceCents', v)}
        />
        <View style={[styles.line, styles.lineLast]}>
          <View style={styles.lineText}>
            <Text>Pai continua pagando água e luz</Text>
            <Text variant="caption" color="inkSoft">
              Ligado, água e luz saem da conta de vocês.
            </Text>
          </View>
          <Switch
            accessibilityLabel="Pai continua pagando água e luz"
            value={params.dadPaysUtilities}
            onValueChange={(v) => set('dadPaysUtilities', v)}
            trackColor={{ false: colors.line, true: colors.forest }}
            thumbColor={colors.surface}
            ios_backgroundColor={colors.line}
          />
        </View>
      </Card>
      <Button variant="text" title="Voltar ao padrão da planilha" onPress={onReset} />
    </Section>
  );
}

type SliderFieldProps = {
  label: string;
  valueLabel: string;
  caption: string;
  minLabel: string;
  maxLabel: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
};

function SliderField({ label, valueLabel, caption, minLabel, maxLabel, value, min, max, step, onChange }: SliderFieldProps) {
  return (
    <View style={[styles.line, styles.sliderLine]}>
      <View style={styles.sliderHead}>
        <Text style={styles.lineText}>{label}</Text>
        <Text variant="money">{valueLabel}</Text>
      </View>
      <Slider
        accessibilityLabel={label}
        accessibilityValue={{ text: valueLabel }}
        value={value}
        minimumValue={min}
        maximumValue={max}
        step={step}
        tapToSeek
        // O slider pode devolver 50000.0000001: volta para o passo inteiro.
        onValueChange={(v) => {
          const rounded = Math.round(v / step) * step;
          if (rounded !== value) onChange(rounded);
        }}
        minimumTrackTintColor={colors.forest}
        maximumTrackTintColor={colors.line}
        thumbTintColor={colors.forest}
        style={styles.slider}
      />
      <View style={styles.sliderScale}>
        <Text variant="caption" color="inkSoft" style={styles.tabular}>
          {minLabel}
        </Text>
        <Text variant="caption" color="inkSoft">
          {caption}
        </Text>
        <Text variant="caption" color="inkSoft" style={styles.tabular}>
          {maxLabel}
        </Text>
      </View>
    </View>
  );
}

type PremiseInputProps = {
  label: string;
  unit?: string;
  value: number;
  onChange: (value: number) => void;
} & ({ kind: 'money' } | { kind: 'hundredths' } | { kind: 'integer'; min: number; max: number });

function formatPremise(props: PremiseInputProps, value: number): string {
  if (props.kind === 'money') return formatBRL(value).replace('R$ ', '');
  if (props.kind === 'hundredths') return formatHundredths(value);
  return String(value);
}

function parsePremise(props: PremiseInputProps, text: string): number | null {
  if (props.kind === 'money') {
    const cents = parseBRL(text);
    return cents !== null && cents >= 0 && cents <= 100_000_000 ? cents : null;
  }
  if (props.kind === 'hundredths') return parseHundredths(text);
  if (!/^\d{1,6}$/.test(text.trim())) return null;
  const n = Number(text.trim());
  return n >= props.min && n <= props.max ? n : null;
}

/**
 * Campo curto de premissa, no estilo linha de extrato. Recalcula a cada dígito válido;
 * ao sair do campo, volta para o último valor válido já formatado.
 */
function PremiseInput(props: PremiseInputProps) {
  const { label, unit, value, onChange } = props;
  const [text, setText] = useState(() => formatPremise(props, value));
  const [seen, setSeen] = useState(value);

  // Valor mudou por fora (ex.: "Voltar ao padrão da planilha"): mostra o novo.
  if (value !== seen) {
    setSeen(value);
    if (parsePremise(props, text) !== value) setText(formatPremise(props, value));
  }

  const invalid = parsePremise(props, text) === null;

  return (
    <View style={styles.line}>
      <Text style={styles.lineText}>{label}</Text>
      <View style={[styles.inputBox, invalid && { borderColor: colors.terracotta }]}>
        {unit === 'R$' ? (
          <Text variant="label" color="inkSoft">
            R$
          </Text>
        ) : null}
        <TextInput
          accessibilityLabel={unit && unit !== 'R$' ? `${label} em ${unit}` : label}
          keyboardType={props.kind === 'integer' ? 'number-pad' : 'decimal-pad'}
          value={text}
          onChangeText={(t) => {
            setText(t);
            const parsed = parsePremise(props, t);
            if (parsed !== null && parsed !== value) onChange(parsed);
          }}
          onBlur={() => setText(formatPremise(props, value))}
          selectTextOnFocus
          selectionColor={colors.forest}
          style={styles.input}
        />
        {unit && unit !== 'R$' ? (
          <Text variant="label" color="inkSoft">
            {unit}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Tabela linha a linha (estilo extrato)
// ---------------------------------------------------------------------------

function StatementTable({ result, onPressRow }: { result: SimulationResult; onPressRow: (key: BaselineKey) => void }) {
  return (
    <Card flush>
      <View style={[styles.tableRow, styles.tableHead]}>
        <AmountColumns
          values={['Hoje', 'Casa toda', 'Sua parte']}
          render={(label) => (
            <Text variant="caption" color="inkSoft" style={styles.amount}>
              {label}
            </Text>
          )}
        />
      </View>
      {result.rows.map((row) => (
        <StatementRow key={row.key} row={row} onPress={isBaselineKey(row.key) ? () => onPressRow(row.key as BaselineKey) : undefined} />
      ))}
      <View style={[styles.tableRow, styles.totalRow]}>
        <Text variant="heading">Total por mês</Text>
        <AmountColumns
          values={[result.todayTotalCents, result.houseTotalCents, result.shareTotalCents]}
          render={(cents, index) => (
            <Text variant="money" style={[styles.amount, styles.amountText, index === 2 && styles.bold]} numberOfLines={1}>
              {formatBRL(cents)}
            </Text>
          )}
        />
      </View>
    </Card>
  );
}

function isBaselineKey(key: SimulationRow['key']): key is BaselineKey {
  return key === 'groceries' || key === 'eating_out' || key === 'home';
}

function StatementRow({ row, onPress }: { row: SimulationRow; onPress?: () => void }) {
  const content = (
    <>
      <View style={styles.rowTitle}>
        <Text>{row.label}</Text>
        <Text variant="caption" color="inkSoft" style={styles.detail} numberOfLines={1}>
          {row.detail}
        </Text>
      </View>
      <AmountColumns
        values={[row.todayCents, row.houseCents, row.shareCents]}
        render={(cents) => (
          <Text
            variant="money"
            color={cents === null || cents === 0 ? 'inkSoft' : 'ink'}
            style={[styles.amount, styles.amountText]}
            numberOfLines={1}>
            {formatBRL(cents ?? 0)}
          </Text>
        )}
      />
    </>
  );

  if (!onPress) return <View style={styles.tableRow}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${row.label}: hoje ${formatBRL(row.todayCents ?? 0)}. Toque para ajustar`}
      onPress={onPress}
      style={({ pressed }) => [styles.tableRow, pressed && { backgroundColor: colors.sand }]}>
      {content}
    </Pressable>
  );
}

function AmountColumns<T>({ values, render }: { values: T[]; render: (value: T, index: number) => ReactNode }) {
  return (
    <View style={styles.amounts}>
      {values.map((value, index) => (
        <View key={index} style={styles.amountCell}>
          {render(value, index)}
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Combinado do casal
// ---------------------------------------------------------------------------

function CoupleNote({ note, onChange }: { note: string; onChange: (note: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(note);

  return (
    <Section
      title="Combinado do casal"
      right={
        editing ? null : (
          <Button
            variant="text"
            title="Editar"
            onPress={() => {
              setText(note);
              setEditing(true);
            }}
          />
        )
      }>
      {editing ? (
        <View style={styles.noteEdit}>
          <TextInput
            accessibilityLabel="Combinado do casal"
            multiline
            autoFocus
            maxLength={1000}
            value={text}
            onChangeText={setText}
            selectionColor={colors.forest}
            style={styles.noteInput}
          />
          <View style={styles.noteActions}>
            <Button
              variant="secondary"
              size="small"
              title="Cancelar"
              onPress={() => setEditing(false)}
            />
            <Button
              size="small"
              title="Salvar"
              onPress={() => {
                onChange(text.trim() === '' ? DEFAULT_NOTE : text.trim());
                setEditing(false);
              }}
            />
          </View>
        </View>
      ) : (
        <Card>
          <Text>{note}</Text>
        </Card>
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: space[8] },
  tabular: { fontVariant: ['tabular-nums'] },
  bold: { fontFamily: type.heading.fontFamily },

  comparison: { gap: space[4] },
  comparisonRow: { flexDirection: 'row', gap: space[4] },
  comparisonCell: { flex: 1, gap: space[1] },
  comparisonValue: { fontSize: 20, lineHeight: 28 },

  goal: { gap: space[3] },
  goalButton: { alignSelf: 'flex-start' },

  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: 56,
    paddingVertical: space[2],
    paddingHorizontal: space[4],
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  lineLast: { borderBottomWidth: 0 },
  lineText: { flex: 1, minWidth: 0 },

  sliderLine: { flexDirection: 'column', alignItems: 'stretch', gap: 0, paddingTop: space[3] },
  sliderHead: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  slider: { height: 40, marginHorizontal: -space[1] },
  sliderScale: { flexDirection: 'row', justifyContent: 'space-between', gap: space[2] },

  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    width: 136,
    minHeight: 40,
    paddingHorizontal: space[3],
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.control,
  },
  input: {
    ...type.money,
    flex: 1,
    minWidth: 0,
    color: colors.ink,
    textAlign: 'right',
    paddingVertical: space[2],
  },

  tableRow: {
    gap: space[1],
    paddingVertical: space[3],
    paddingHorizontal: space[4],
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  tableHead: { paddingVertical: space[2], backgroundColor: colors.sand },
  totalRow: { borderBottomWidth: 0, backgroundColor: colors.sand },
  rowTitle: { flexDirection: 'row', alignItems: 'baseline', gap: space[2] },
  detail: { flex: 1, textAlign: 'right' },
  amounts: { flexDirection: 'row', gap: space[2] },
  amountCell: { flex: 1, minWidth: 0 },
  amount: { textAlign: 'right' },
  amountText: { fontSize: 14, lineHeight: 20 },

  noteEdit: { gap: space[3] },
  noteInput: {
    ...type.body,
    color: colors.ink,
    minHeight: 96,
    padding: space[3],
    textAlignVertical: 'top',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.control,
  },
  noteActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: space[2] },
});
