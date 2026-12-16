import type { indicatorsResponseSchema } from '@culturadev/contracts';
import type { z } from 'zod';
import { importText } from '../lib/import-text';
import { questionTitle } from '../lib/research-questionnaire';

type Items = z.infer<typeof indicatorsResponseSchema>['data'];

export function ImportIndicators({
  items,
  locale,
}: {
  items: Items;
  locale: keyof typeof importText;
}) {
  const text = importText[locale];
  const number = new Intl.NumberFormat(locale);
  const percent = new Intl.NumberFormat(locale, {
    style: 'percent',
    maximumFractionDigits: 2,
  });
  const visible = items.filter((item) => item.status === 'visible');
  const withheld = items.filter((item) => item.status === 'suppressed');
  const empty = items.filter((item) => item.status === 'empty');
  const themes = new Map<string, typeof visible>();
  for (const item of visible) {
    const theme = item.dimension === item.question ? '' : item.dimension;
    const group = themes.get(theme) ?? [];
    group.push(item);
    themes.set(theme, group);
  }

  return (
    <>
      <p>
        {text.indicatorSummary(
          number.format(visible.length),
          number.format(items.length),
        )}
      </p>
      {withheld.length > 0 && (
        <div className="indicator-note">
          <p>{text.privacyRule}</p>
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
        </div>
      )}
      {empty.length > 0 && (
        <details className="indicator-note">
          <summary>{text.emptyQuestions(number.format(empty.length))}</summary>
          <ul>
            {empty.map((item) => (
              <li key={item.key}>{questionTitle(item.question)}</li>
            ))}
          </ul>
        </details>
      )}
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
