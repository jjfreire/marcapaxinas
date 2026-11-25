import type { Dictionary } from "./es";

export const gl: Dictionary = {
  common: {
    save: "Gardar",
    saved: "Gardado.",
    forbidden: "Só quen administra o club pode facer isto.",
    invalidForm: "Revisa os campos marcados.",
    required: "Obrigatorio.",
    tooLong: "Demasiado longo.",
    invalid: "Non é válido.",
  },
  nav: {
    home: "Inicio",
    club: "Club",
    me: "A miña conta",
  },
  units: {
    chapter: {
      name: "Por capítulo",
      short: "cap. {n}",
      length: "Número de capítulos",
    },
    page: {
      name: "Por páxina",
      short: "páx. {n}",
      length: "Número de páxinas",
    },
    percent: {
      name: "Por porcentaxe",
      short: "{n} %",
      length: "Porcentaxe",
    },
  },
  welcome: {
    title: "Precisas unha invitación",
    body: "Pídelle a alguén do club a ligazón de invitación para entrar.",
  },
  join: {
    title: "Únete ao club",
    titleFirst: "Crea o club",
    firstHelp: "Es a primeira persoa: o club créase contigo e ti adminístralo.",
    clubName: "Nome do club",
    name: "O teu nome",
    avatar: "Escolle unha icona",
    submit: "Entrar",
    invalidInvite: "Esta ligazón de invitación non é válida.",
  },
  home: {
    noBook: "Aínda non hai ningún libro.",
    addFirstBook: "Engade o primeiro libro",
    addBook: "Engadir libro",
    pickedBy: "Escolleuno {name}",
    meeting: "Quedada: {date}",
    meetingPlace: "en {place}",
    progressTitle: "Por onde imos",
    notStarted: "Sen comezar",
    finished: "Rematado",
    myProgress: "Levo lido ata…",
    upcoming: "Próximo libro",
  },
  book: {
    newTitle: "Novo libro",
    title: "Título",
    author: "Autor/a",
    month: "Mes",
    pickedBy: "Escólleo",
    nobody: "Ninguén en concreto",
    meetingAt: "Data e hora da quedada",
    meetingPlace: "Lugar da quedada",
    optional: "opcional",
    submit: "Crear libro",
    percentNote: "Márcase do 1 ao 100 %.",
  },
  club: {
    title: "Axustes do club",
    name: "Nome do club",
    anchorUnit: "Como marcamos o progreso",
    anchorHelp:
      "Aplícase aos libros novos. Por capítulo funciona aínda que cada quen lea unha edición distinta.",
    editWindow: "Minutos para editar unha nota despois de publicala",
  },
  me: {
    title: "A miña conta",
    language: "Idioma",
    devices: "Entrar desde outro dispositivo",
    devicesHelp:
      "Xera unha ligazón dun só uso e ábrea no outro móbil ou ordenador. Caduca en 15 minutos.",
    generate: "Xerar ligazón",
    copy: "Copiar",
    copied: "Copiado",
    logout: "Pechar sesión neste dispositivo",
  },
  login: {
    title: "Entrar neste dispositivo",
    body: "Vas entrar como {name}.",
    submit: "Entrar",
    invalid:
      "Esta ligazón caducou ou xa se usou. Xera outra desde un dispositivo onde teñas a sesión aberta.",
  },
};
