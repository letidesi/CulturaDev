import { localeSchema } from '@culturadev/contracts';
import type { Locale } from '@culturadev/contracts';

export const localeCookie = 'culturadev_locale';

export const languageNames: Record<Locale, string> = {
  'pt-BR': 'Português (Brasil)',
  en: 'English',
  es: 'Español',
};

export function localeOrDefault(value: unknown): Locale {
  const locale = localeSchema.safeParse(value);
  return locale.success ? locale.data : 'pt-BR';
}

const translations = {
  'pt-BR': {
    language: 'Idioma da interface',
    skip: 'Ir para o conteúdo',
    homeTitle: 'Cultura de trabalho na tecnologia',
    homeDescription:
      'O CulturaDev reúne indicadores de uma pesquisa acadêmica sobre as experiências de profissionais de desenvolvimento de software.',
    loginTitle: 'Acesse o CulturaDev',
    loginDescription:
      'Entre com a conta autorizada para acessar a área de trabalho da pesquisa.',
    signIn: 'Entrar com minha conta',
    resume: 'Já entrei. Abrir área de trabalho',
    callbackTitle: 'Concluindo o acesso',
    loading: 'Verificando sua sessão…',
    sessionMissing: 'Sua sessão não está disponível',
    sessionMissingDetail: 'Entre com sua conta para continuar.',
    sessionError: 'Não conseguimos verificar a sessão',
    sessionErrorDetail: 'Tente novamente em instantes.',
    retry: 'Tentar novamente',
    workspaceTitle: 'Área de trabalho',
    workspaceDescription:
      'Acompanhe os indicadores da pesquisa e gerencie suas preferências.',
    account: 'Sua conta',
    role: 'Perfil de acesso',
    admin: 'Administrador',
    member: 'Participante autorizado',
    identifier: 'Identificador da conta',
    preferences: 'Preferências',
    savedLanguage: 'Idioma da conta',
    save: 'Salvar idioma',
    saveSuccess: 'Idioma atualizado.',
    saveError: 'Não foi possível salvar o idioma. Tente novamente.',
    signOut: 'Sair da sessão',
    signOutError: 'Não foi possível confirmar a saída. Tente novamente.',
    indicators: 'Indicadores da pesquisa',
    empty:
      'Os indicadores estarão disponíveis após a importação das respostas.',
  },
  en: {
    language: 'Interface language',
    skip: 'Skip to content',
    homeTitle: 'Work culture in technology',
    homeDescription:
      'CulturaDev brings together academic research indicators about the experiences of software development professionals.',
    loginTitle: 'Access CulturaDev',
    loginDescription:
      'Sign in with an authorized account to access the research workspace.',
    signIn: 'Sign in with my account',
    resume: 'I’m signed in. Open workspace',
    callbackTitle: 'Completing sign-in',
    loading: 'Checking your session…',
    sessionMissing: 'Your session is unavailable',
    sessionMissingDetail: 'Sign in to continue.',
    sessionError: 'We couldn’t verify your session',
    sessionErrorDetail: 'Try again in a moment.',
    retry: 'Try again',
    workspaceTitle: 'Workspace',
    workspaceDescription:
      'View the research indicators and manage your preferences.',
    account: 'Your account',
    role: 'Access role',
    admin: 'Administrator',
    member: 'Authorized member',
    identifier: 'Account identifier',
    preferences: 'Preferences',
    savedLanguage: 'Account language',
    save: 'Save language',
    saveSuccess: 'Language updated.',
    saveError: 'We couldn’t save the language. Try again.',
    signOut: 'Sign out',
    signOutError: 'We couldn’t confirm sign-out. Try again.',
    indicators: 'Research indicators',
    empty: 'Indicators will be available after the responses are imported.',
  },
  es: {
    language: 'Idioma de la interfaz',
    skip: 'Ir al contenido',
    homeTitle: 'Cultura laboral en tecnología',
    homeDescription:
      'CulturaDev reúne indicadores de una investigación académica sobre las experiencias de profesionales del desarrollo de software.',
    loginTitle: 'Accede a CulturaDev',
    loginDescription:
      'Inicia sesión con una cuenta autorizada para acceder al espacio de trabajo de la investigación.',
    signIn: 'Entrar con mi cuenta',
    resume: 'Ya inicié sesión. Abrir espacio de trabajo',
    callbackTitle: 'Finalizando el inicio de sesión',
    loading: 'Verificando tu sesión…',
    sessionMissing: 'Tu sesión no está disponible',
    sessionMissingDetail: 'Inicia sesión para continuar.',
    sessionError: 'No pudimos verificar tu sesión',
    sessionErrorDetail: 'Inténtalo de nuevo en unos instantes.',
    retry: 'Intentar de nuevo',
    workspaceTitle: 'Espacio de trabajo',
    workspaceDescription:
      'Consulta los indicadores de la investigación y gestiona tus preferencias.',
    account: 'Tu cuenta',
    role: 'Perfil de acceso',
    admin: 'Administrador',
    member: 'Miembro autorizado',
    identifier: 'Identificador de la cuenta',
    preferences: 'Preferencias',
    savedLanguage: 'Idioma de la cuenta',
    save: 'Guardar idioma',
    saveSuccess: 'Idioma actualizado.',
    saveError: 'No pudimos guardar el idioma. Inténtalo de nuevo.',
    signOut: 'Cerrar sesión',
    signOutError:
      'No pudimos confirmar el cierre de sesión. Inténtalo de nuevo.',
    indicators: 'Indicadores de la investigación',
    empty:
      'Los indicadores estarán disponibles cuando se importen las respuestas.',
  },
} satisfies Record<Locale, Record<string, string>>;

export function messages(locale: Locale) {
  return translations[locale];
}
