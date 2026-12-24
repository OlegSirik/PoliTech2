import { CalculatorTemplate, CalculatorVar, FormulaLine } from './catalog.models';

/** Как TextProcessorService.toReadableText в PtDockerFront. */
export function readableFormulaText(lines: FormulaLine[], vars: CalculatorVar[] = []): string {
  if (!lines.length) {
    return '';
  }
  const names = new Map(vars.filter((item) => item.varCode).map((item) => [item.varCode, item.varName || item.varCode]));
  const label = (value: string | number | null | undefined): string => {
    const text = value == null ? '' : String(value);
    return text ? names.get(text) || text : '';
  };
  return [...lines]
    .sort((a, b) => {
      const left = Number.parseInt(String(a.nr || '0'), 10);
      const right = Number.parseInt(String(b.nr || '0'), 10);
      return (Number.isNaN(left) ? 0 : left) - (Number.isNaN(right) ? 0 : right);
    })
    .map((line) => {
      const nr = line.nr == null ? '' : String(line.nr);
      const conditionLeft = label(line.conditionLeft);
      const conditionOperator = line.conditionOperator || '';
      const conditionRight = label(line.conditionRight);
      const expressionResult = label(line.expressionResult);
      const expressionLeft = label(line.expressionLeft);
      const expressionOperator = line.expressionOperator || '';
      const expressionRight = label(line.expressionRight);
      const postProcessor = line.postProcessor || '';
      let expression = expressionLeft;
      if (expressionOperator === 'min') {
        expression = `Меньшее из (${expressionLeft}, ${expressionRight})`;
      } else if (expressionOperator === 'max') {
        expression = `Большее из (${expressionLeft}, ${expressionRight})`;
      } else if (expressionOperator && expressionRight) {
        expression = `${expressionLeft} ${expressionOperator} ${expressionRight}`;
      }
      if (postProcessor) {
        expression = `${expression} >> ${postProcessor}`;
      }
      const condition = conditionOperator ? `if ${conditionLeft} ${conditionOperator} ${conditionRight} then ` : '';
      return `${nr ? `${nr} ` : ''}${condition}${expressionResult} = ${expression}`;
    })
    .join('\n');
}

/** Формулы шаблона из calculator.formulas, как на экране PtDockerFront. */
export function templateFormulaTexts(template: CalculatorTemplate): { name: string; text: string }[] {
  const calculator = template.calculator;
  return (calculator?.formulas ?? [])
    .filter((formula) => !!formula)
    .map((formula) => ({
      name: formula.varName || formula.varCode || '',
      text: readableFormulaText(formula.lines ?? [], calculator?.vars ?? []),
    }));
}
