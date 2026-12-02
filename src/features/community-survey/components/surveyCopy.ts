/** Every string the public survey writes itself. The questions and choices come from the published version. */
export const surveyCopy = {
  title: "A few questions from SDC",
  logo: "Social Development Centre Waterloo Region",
  envelope: {
    open: "Open your letter from SDC",
    hintClick: "Click the envelope to open your letter",
    hintTap: "Tap the envelope to open your letter",
  },
  welcome: {
    hello: (name: string | null) => (name ? `Hi ${name}` : "Hello"),
    back: (name: string | null) => (name ? `Welcome back, ${name}` : "Welcome back"),
    body: "A few questions about what matters to you. Your answers help SDC decide what to do next.",
    start: "Begin",
    resume: "Continue",
  },
  progress: (n: number, total: number) => `Question ${n} of ${total}`,
  progressLabel: "Survey progress",
  required: "Required",
  back: "Back",
  next: "Next",
  skip: "Skip for now",
  finish: "Finish",
  tryAgain: "Try again",
  answerLabel: "Your answer",
  rankHint: "Drag to reorder, or use the arrows. Your top choice goes first.",
  otherText: "Tell us more",
  chooseOne: "Choose one",
  errors: {
    required: "Answer this question to continue.",
    saveFailed: "We couldn't save your answer. It's still here, so try again.",
    offline: "You're offline. Your answers stay on this page until you're back.",
  },
  done: {
    heading: (name: string | null) => (name ? `Thank you, ${name}` : "Thank you"),
    body: "Your answers help SDC shape what comes next.",
    goose: "A Canada goose in a party hat, wings up, honking in celebration",
  },
  finished: {
    heading: (name: string | null) => (name ? `Thanks, ${name}` : "Thanks"),
    body: "You've already finished this survey, and your answers are with us.",
  },
  closed: {
    heading: "This link has closed",
    body: "This survey link is no longer active. Thank you for being part of SDC.",
  },
  loadFailed: {
    heading: "We couldn't load the survey",
    body: "Check your connection, then try again.",
  },
  notFound: {
    heading: "We couldn't find that link",
    body: "Check that you copied the whole address from your email.",
  },
} as const;
