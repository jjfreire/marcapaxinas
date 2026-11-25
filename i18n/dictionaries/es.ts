// Source of truth for UI copy: gl.ts and en.ts must have the same keys
// (the `Dictionary` type enforces it).

export const es = {
  common: {
    save: "Guardar",
    saved: "Guardado.",
    forbidden: "Solo quien administra el club puede hacer esto.",
    invalidForm: "Revisa los campos marcados.",
    required: "Obligatorio.",
    tooLong: "Demasiado largo.",
    invalid: "No es válido.",
  },
  nav: {
    home: "Inicio",
    club: "Club",
    me: "Mi cuenta",
  },
  units: {
    chapter: {
      name: "Por capítulo",
      short: "cap. {n}",
      length: "Número de capítulos",
    },
    page: {
      name: "Por página",
      short: "pág. {n}",
      length: "Número de páginas",
    },
    percent: {
      name: "Por porcentaje",
      short: "{n} %",
      length: "Porcentaje",
    },
  },
  welcome: {
    title: "Necesitas una invitación",
    body: "Pide a alguien del club el enlace de invitación para entrar.",
  },
  join: {
    title: "Únete al club",
    titleFirst: "Crea el club",
    firstHelp: "Eres la primera persona: el club se crea contigo y tú lo administras.",
    clubName: "Nombre del club",
    name: "Tu nombre",
    avatar: "Elige un icono",
    submit: "Entrar",
    invalidInvite: "Este enlace de invitación no es válido.",
  },
  home: {
    noBook: "Todavía no hay ningún libro.",
    addFirstBook: "Añade el primer libro",
    addBook: "Añadir libro",
    pickedBy: "Lo eligió {name}",
    meeting: "Quedada: {date}",
    meetingPlace: "en {place}",
    progressTitle: "Por dónde vamos",
    notStarted: "Sin empezar",
    finished: "Terminado",
    myProgress: "Llevo leído hasta…",
    upcoming: "Próximo libro",
  },
  book: {
    newTitle: "Nuevo libro",
    title: "Título",
    author: "Autor/a",
    month: "Mes",
    pickedBy: "Lo elige",
    nobody: "Nadie en concreto",
    meetingAt: "Fecha y hora de la quedada",
    meetingPlace: "Lugar de la quedada",
    optional: "opcional",
    submit: "Crear libro",
    percentNote: "Se marca del 1 al 100 %.",
  },
  club: {
    title: "Ajustes del club",
    name: "Nombre del club",
    anchorUnit: "Cómo marcamos el progreso",
    anchorHelp:
      "Se aplica a los libros nuevos. Por capítulo funciona aunque cada uno lea una edición distinta.",
    editWindow: "Minutos para editar una nota después de publicarla",
  },
  me: {
    title: "Mi cuenta",
    language: "Idioma",
    devices: "Entrar desde otro dispositivo",
    devicesHelp:
      "Genera un enlace de un solo uso y ábrelo en el otro móvil u ordenador. Caduca en 15 minutos.",
    generate: "Generar enlace",
    copy: "Copiar",
    copied: "Copiado",
    logout: "Cerrar sesión en este dispositivo",
  },
  login: {
    title: "Entrar en este dispositivo",
    body: "Vas a entrar como {name}.",
    submit: "Entrar",
    invalid:
      "Este enlace ha caducado o ya se usó. Genera otro desde un dispositivo donde tengas la sesión abierta.",
  },
};

export type Dictionary = typeof es;
