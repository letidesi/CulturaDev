import { localeSchema } from '@culturadev/contracts';
import type { Locale } from '@culturadev/contracts';
import type { Request } from 'express';

export function supportedLocale(value: unknown): Locale | undefined {
  if (typeof value !== 'string') return undefined;
  const tag = value.trim().toLowerCase();
  if (!/^[a-z]{2,3}(?:-[a-z0-9]{1,8})*$/.test(tag)) return undefined;

  const primary = tag.split('-')[0];
  if (primary === 'pt') return 'pt-BR';
  const result = localeSchema.safeParse(primary);
  return result.success ? result.data : undefined;
}

function headerLocale(header: string): Locale | undefined {
  const ranges = header.split(',').flatMap((entry) => {
    const [tag = '', ...parameters] = entry.trim().split(';');
    const quality = parameters[0]?.trim();
    if (
      parameters.length > 1 ||
      (quality !== undefined &&
        !/^q=(?:0(?:\.\d{1,3})?|1(?:\.0{1,3})?)$/i.test(quality))
    ) {
      return [];
    }
    const weight = quality === undefined ? 1 : Number(quality.slice(2));
    return [{ tag: tag.trim(), weight }];
  });
  const explicit = new Map<Locale, number>();
  let wildcard = 0;
  for (const { tag, weight } of ranges) {
    if (tag === '*') {
      wildcard = Math.max(wildcard, weight);
    } else {
      const locale = supportedLocale(tag);
      if (locale)
        explicit.set(locale, Math.max(explicit.get(locale) ?? 0, weight));
    }
  }

  const ranked = [...explicit];
  for (const locale of localeSchema.options) {
    if (!explicit.has(locale)) ranked.push([locale, wildcard]);
  }
  return ranked.sort((a, b) => b[1] - a[1]).find((entry) => entry[1] > 0)?.[0];
}

export function resolveLocale(
  request: Request,
  preference?: Locale | null,
): Locale {
  return (
    supportedLocale(request.query.lang) ??
    preference ??
    headerLocale(request.get('accept-language') ?? '') ??
    'pt-BR'
  );
}

type Translation = Record<Locale, string>;
const statusMessages: Record<number, Translation> = {
  400: {
    'pt-BR': 'Requisição inválida',
    en: 'Bad request',
    es: 'Solicitud no válida',
  },
  401: {
    'pt-BR': 'Autenticação necessária',
    en: 'Authentication required',
    es: 'Autenticación necesaria',
  },
  403: { 'pt-BR': 'Acesso negado', en: 'Access denied', es: 'Acceso denegado' },
  404: {
    'pt-BR': 'Recurso não encontrado',
    en: 'Resource not found',
    es: 'Recurso no encontrado',
  },
  409: {
    'pt-BR': 'Conflito com um recurso existente',
    en: 'Conflict with an existing resource',
    es: 'Conflicto con un recurso existente',
  },
  413: {
    'pt-BR': 'Conteúdo muito grande',
    en: 'Payload too large',
    es: 'Contenido demasiado grande',
  },
  422: {
    'pt-BR': 'Dados inválidos',
    en: 'Invalid data',
    es: 'Datos no válidos',
  },
  500: { 'pt-BR': 'Erro interno', en: 'Internal error', es: 'Error interno' },
  502: {
    'pt-BR': 'Provedor de autenticação indisponível',
    en: 'Identity provider unavailable',
    es: 'Proveedor de identidad no disponible',
  },
};
const validationMessage: Translation = {
  'pt-BR': 'Informe um valor válido para este campo.',
  en: 'Enter a valid value for this field.',
  es: 'Ingrese un valor válido para este campo.',
};

export function statusTitle(status: number, locale: Locale): string {
  return (statusMessages[status] ?? {
    'pt-BR': 'Falha na requisição',
    en: 'Request failed',
    es: 'Falló la solicitud',
  })[locale];
}

const csvMessages: Record<string, Translation> = {
  csv_structure: {
    'pt-BR': 'Revise a estrutura e as aspas do CSV.',
    en: 'Check the CSV structure and quotes.',
    es: 'Revise la estructura y las comillas del CSV.',
  },
  csv_row_count: {
    'pt-BR': 'Inclua entre 1 e 2.000 respostas.',
    en: 'Include between 1 and 2,000 responses.',
    es: 'Incluya entre 1 y 2.000 respuestas.',
  },
  csv_duplicate_header: {
    'pt-BR': 'Cada cabeçalho precisa ser único.',
    en: 'Each header must be unique.',
    es: 'Cada encabezado debe ser único.',
  },
  csv_missing_column: {
    'pt-BR': 'Coluna definida no dicionário ausente no CSV.',
    en: 'A dictionary column is missing from the CSV.',
    es: 'Falta una columna del diccionario en el CSV.',
  },
  csv_unknown_eligibility: {
    'pt-BR': 'Use uma opção de elegibilidade do dicionário.',
    en: 'Use an eligibility option from the dictionary.',
    es: 'Use una opción de elegibilidad del diccionario.',
  },
  csv_unknown_option: {
    'pt-BR': 'Use apenas as opções previstas no dicionário.',
    en: 'Use only options listed in the dictionary.',
    es: 'Use solo las opciones del diccionario.',
  },
};

export function invalidFieldMessage(locale: Locale, code = ''): string {
  return (csvMessages[code] ?? validationMessage)[locale];
}
