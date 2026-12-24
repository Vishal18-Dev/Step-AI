export const en = {
  appName: 'Step AI',
  tabs: { home: 'Home', profile: 'Profile' },
  signIn: {
    title: 'Sign in',
    help: 'Use the email and password you chose when you accepted your invitation.',
    email: 'Email',
    password: 'Password',
    submit: 'Sign in',
    errors: {
      rejected: 'That email and password do not match an account.',
      tooManyAttempts: 'Too many attempts. Wait a minute and try again.',
      notAPatient: 'This app is for patients. Clinicians can sign in on the website.',
      unreachable: 'We could not reach Step AI. Check your internet connection and try again.',
      failed: 'Something went wrong. Please try again.',
    },
  },
  home: {
    greeting: 'Hello, {{name}}',
    noProgramTitle: 'No program yet',
    noProgramBody: 'Your exercises will appear here once your clinician assigns a program.',
  },
  profile: { name: 'Name', signOut: 'Sign out' },
  common: { working: 'Please wait…', retry: 'Try again' },
} as const;
