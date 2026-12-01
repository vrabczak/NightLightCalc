if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const checkForUpdate = async () => {
    const controller = navigator.serviceWorker.controller
    const url = new URL(import.meta.env.BASE_URL + 'sw.js', document.baseURI)
    const registration = await navigator.serviceWorker.register(url, { updateViaCache: 'none' })
    // The initial registration already fetched the worker for this load.
    if (!registration.active) return
    await registration.update()

    const worker = registration.installing ?? registration.waiting ?? registration.active
    if (!controller || !worker || worker === controller) return

    const reloadWhenActive = () => {
      if (worker.state !== 'activated') return
      worker.removeEventListener('statechange', reloadWhenActive)
      window.location.reload()
    }
    worker.addEventListener('statechange', reloadWhenActive)
    reloadWhenActive()
  }

  void checkForUpdate().catch((error: unknown) => {
    if (navigator.onLine) console.warn('Kontrola aktualizace aplikace se nezdařila.', error)
  })
}
