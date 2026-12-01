if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const register = () => {
    const url = new URL(import.meta.env.BASE_URL + 'sw.js', document.baseURI)
    navigator.serviceWorker.register(url).catch((error: unknown) => {
      console.warn('Registrace offline režimu se nezdařila.', error)
    })
  }

  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register, { once: true })
}
