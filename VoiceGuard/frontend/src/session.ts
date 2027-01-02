// This hint prevents a sign-in flash on reload. Only the server can restore an account.
const hint = 'voiceguard.returning'

export function sessionExpected() {
  try {
    return localStorage.getItem(hint) === '1'
  } catch {
    return false
  }
}

export function rememberSession(signedIn: boolean) {
  try {
    if (signedIn) localStorage.setItem(hint, '1')
    else localStorage.removeItem(hint)
  } catch {
    // Private browsing may disable storage. Session checks still work.
  }
}
