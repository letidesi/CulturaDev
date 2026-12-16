import type {
  ImportBatch,
  indicatorsResponseSchema,
} from '@culturadev/contracts';
import { useState } from 'react';
import type { z } from 'zod';
import { importText } from '../lib/import-text';
import { questionTitle } from '../lib/research-questionnaire';

type Items = z.infer<typeof indicatorsResponseSchema>['data'];
const themeOf = (item: Items[number]) =>
  item.dimension === item.question ? '' : item.dimension;

export function ImportIndicators({
  items,
  batch,
  locale,
  report = false,
}: {
  items: Items;
  batch: Pick<ImportBatch, 'name'> &
    Partial<Pick<ImportBatch, 'totalRows' | 'eligibleRows'>>;
  locale: keyof typeof importText;
  report?: boolean;
}) {
  const text = importText[locale];
  const [themeIndex, setThemeIndex] = useState(-1);
  const allThemes = [...new Set(items.map(themeOf))];
  const selected = allThemes[themeIndex];
  const scoped =
    selected === undefined
      ? items
      : items.filter((item) => themeOf(item) === selected);
  const number = new Intl.NumberFormat(locale);
  const percent = new Intl.NumberFormat(locale, {
    style: 'percent',
    maximumFractionDigits: 2,
  });
  const visible = scoped.filter((item) => item.status === 'visible');
  const withheld = scoped.filter((item) => item.status === 'suppressed');
  const empty = scoped.filter((item) => item.status === 'empty');
  const themes = new Map<string, typeof visible>();
  for (const item of visible) {
    const theme = themeOf(item);
    const group = themes.get(theme) ?? [];
    group.push(item);
    themes.set(theme, group);
  }

  return (
    <>
      <div className="indicator-overview">
        {!report && <h3>{batch.name}</h3>}
        {batch.totalRows !== undefined && batch.eligibleRows !== undefined && (
          <dl className="indicator-totals">
            <div>
              <dt>{text.received}</dt>
              <dd>{number.format(batch.totalRows)}</dd>
            </div>
            <div>
              <dt>{text.eligibleTotal}</dt>
              <dd>{number.format(batch.eligibleRows)}</dd>
            </div>
          </dl>
        )}
      </div>
      {!report && allThemes.length > 1 && (
        <label className="imports-field indicator-filter">
          {text.filterTheme}
          <select
            value={themeIndex}
            onChange={(event) => setThemeIndex(Number(event.target.value))}
          >
            <option value={-1}>{text.allThemes}</option>
            {allThemes.map((theme, index) => {
              const questions = items.filter((item) => themeOf(item) === theme);
              const available = questions.filter(
                (item) => item.status === 'visible',
              ).length;
              return (
                <option key={theme} value={index}>
                  {text.themeOption(
                    theme || text.otherQuestions,
                    number.format(available),
                    number.format(questions.length),
                  )}
                </option>
              );
            })}
          </select>
        </label>
      )}
      <p>
        {text.indicatorSummary(
          number.format(visible.length),
          number.format(scoped.length),
        )}
      </p>
      {withheld.length > 0 && (
        <div className="indicator-note">
          {!report && <p>{text.privacyRule}</p>}
          {report ? (
            <p>{text.withheldQuestions(number.format(withheld.length))}</p>
          ) : (
            <details>
              <summary>
                {text.withheldQuestions(number.format(withheld.length))}
              </summary>
              <ul>
                {withheld.map((item) => (
                  <li key={item.key}>{questionTitle(item.question)}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
      {empty.length > 0 &&
        (report ? (
          <p>{text.emptyQuestions(number.format(empty.length))}</p>
        ) : (
          <details className="indicator-note">
            <summary>
              {text.emptyQuestions(number.format(empty.length))}
            </summary>
            <ul>
              {empty.map((item) => (
                <li key={item.key}>{questionTitle(item.question)}</li>
              ))}
            </ul>
          </details>
        ))}
      {[...themes].map(([theme, group]) => (
        <div className="indicator-theme" key={theme}>
          {theme && <h3>{theme}</h3>}
          {group.map((item) => (
            <article key={item.key} className="indicator-item">
              {theme ? (
                <h4>{questionTitle(item.question)}</h4>
              ) : (
                <h3>{questionTitle(item.question)}</h3>
              )}
              <p>
                {text.denominator} {number.format(item.denominator)}
              </p>
              {item.format === 'agreement_grouped' && (
                <p className="indicator-scale">{text.groupedAgreement}</p>
              )}
              <ul>
                {item.options.map((option) => (
                  <li key={option.label}>
                    <span>
                      {option.label} · {number.format(option.count)} (
                      {percent.format(option.percentage / 100)})
                    </span>
                    <meter
                      min={0}
                      max={100}
                      value={option.percentage}
                      aria-label={option.label}
                    />
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      ))}
    </>
  );
}
