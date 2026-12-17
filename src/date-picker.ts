import './date-picker.css'

const dayMs = 86_400_000
const monthFormat = new Intl.DateTimeFormat('cs-CZ', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const dayFormat = new Intl.DateTimeFormat('cs-CZ', { dateStyle: 'full', timeZone: 'UTC' })
const isoDay = (date: Date) => date.toISOString().slice(0, 10)
const utcTime = (date: Date) => date.toISOString().slice(11, 16)

function monthStart(date: Date) {
  const first = new Date(date)
  first.setUTCDate(1)
  first.setUTCHours(0, 0, 0, 0)
  return first
}

function moveMonth(date: Date, count: number) {
  const next = monthStart(date)
  next.setUTCMonth(next.getUTCMonth() + count + 1, 0)
  next.setUTCDate(Math.min(date.getUTCDate(), next.getUTCDate()))
  return next
}

export function createDatePicker(
  button: HTMLButtonElement, getSelection: () => { date: Date; isFlight: boolean },
  change: (selection: Date) => void,
) {
  const dialog = document.createElement('dialog')
  dialog.className = 'date-picker'
  dialog.setAttribute('aria-labelledby', 'date-picker-heading')
  dialog.innerHTML = `
    <form class="date-picker-form">
      <h2 id="date-picker-heading">Datum a čas pozorování</h2>
      <div class="date-picker-month">
        <button type="button" class="date-picker-nav" data-move="-1" aria-label="Předchozí měsíc">
          <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m12 5-5 5 5 5"/></svg>
        </button>
        <strong class="date-picker-title" aria-live="polite"></strong>
        <button type="button" class="date-picker-nav" data-move="1" aria-label="Další měsíc">
          <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m8 5 5 5-5 5"/></svg>
        </button>
      </div>
      <div class="date-picker-week" aria-hidden="true"><span>Po</span><span>Út</span><span>St</span><span>Čt</span><span>Pá</span><span>So</span><span>Ne</span></div>
      <div class="date-picker-days" role="group" aria-label="Výběr dne"></div>
      <label class="date-picker-clock"><span>Čas <small>UTC</small></span><input type="time" required step="60" aria-label="Čas v UTC"></label>
      <div class="date-picker-actions">
        <button type="button" class="date-picker-dismiss">Zrušit</button>
        <button type="submit" class="date-picker-apply">Použít</button>
      </div>
    </form>`
  document.body.append(dialog)
  const form = dialog.querySelector('form')!
  const monthTitle = dialog.querySelector<HTMLElement>('.date-picker-title')!
  const days = dialog.querySelector<HTMLElement>('.date-picker-days')!
  const time = dialog.querySelector<HTMLInputElement>('input')!
  let picked: Date
  let focusDate: Date
  button.setAttribute('aria-haspopup', 'dialog')
  button.setAttribute('aria-expanded', 'false')

  function draw() {
    const first = monthStart(focusDate)
    const offset = (first.getUTCDay() + 6) % 7
    const today = isoDay(new Date())
    const focusedDay = isoDay(focusDate)
    const pickedDay = isoDay(picked)
    monthTitle.textContent = monthFormat.format(first)
    const fragment = document.createDocumentFragment()
    for (let index = 0; index < 42; index++) {
      const date = new Date(first.getTime() + (index - offset) * dayMs)
      const key = isoDay(date)
      const day = document.createElement('button')
      day.type = 'button'
      day.dataset.day = key
      day.tabIndex = key === focusedDay ? 0 : -1
      day.textContent = String(date.getUTCDate())
      day.className = date.getUTCMonth() === first.getUTCMonth() ? '' : 'date-picker-adjacent'
      day.setAttribute('aria-label', dayFormat.format(date))
      day.setAttribute('aria-pressed', String(key === pickedDay))
      if (key === today) day.setAttribute('aria-current', 'date')
      fragment.append(day)
    }
    days.replaceChildren(fragment)
  }

  function focusDay() {
    days.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus({ preventScroll: true })
  }

  function position() {
    if (!dialog.open) return
    const anchor = button.getBoundingClientRect()
    const viewport = window.visualViewport
    const minX = (viewport?.offsetLeft ?? 0) + 10
    const minY = (viewport?.offsetTop ?? 0) + 10
    const maxX = minX + (viewport?.width ?? window.innerWidth) - 20 - dialog.offsetWidth
    const maxY = minY + (viewport?.height ?? window.innerHeight) - 20 - dialog.offsetHeight
    const above = anchor.top - dialog.offsetHeight - 8
    const below = anchor.bottom + 8
    const top = below <= maxY ? below : above
    dialog.style.left = Math.max(minX, Math.min(anchor.right - dialog.offsetWidth, maxX)) + 'px'
    dialog.style.top = Math.max(minY, Math.min(top, maxY)) + 'px'
  }

  button.addEventListener('click', () => {
    if (dialog.open) return
    const { date, isFlight } = getSelection()
    picked = date
    focusDate = new Date(picked)
    dialog.querySelector('#date-picker-heading')!.textContent = isFlight ? 'Datum a čas vzletu' : 'Datum a čas pozorování'
    time.step = isFlight ? '1' : '60'
    time.value = isFlight ? picked.toISOString().slice(11, 19) : utcTime(picked)
    draw()
    dialog.showModal()
    button.setAttribute('aria-expanded', 'true')
    position()
    focusDay()
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    window.visualViewport?.addEventListener('resize', position)
  })

  dialog.addEventListener('close', () => {
    button.setAttribute('aria-expanded', 'false')
    window.removeEventListener('resize', position)
    window.removeEventListener('scroll', position, true)
    window.visualViewport?.removeEventListener('resize', position)
    button.focus({ preventScroll: true })
  })

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) {
      const rect = dialog.getBoundingClientRect()
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close()
      return
    }
    const control = (event.target as Element).closest<HTMLButtonElement>('button')
    if (!control) return
    if (control.dataset.move) {
      focusDate = moveMonth(focusDate, Number(control.dataset.move))
      draw()
    } else if (control.dataset.day) {
      picked = new Date(control.dataset.day + 'T00:00:00Z')
      focusDate = new Date(picked)
      draw()
      focusDay()
    } else if (control.classList.contains('date-picker-dismiss')) {
      dialog.close()
    }
  })

  days.addEventListener('keydown', (event) => {
    const weekday = (focusDate.getUTCDay() + 6) % 7
    const deltas: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -weekday, End: 6 - weekday }
    if (event.key in deltas) focusDate = new Date(focusDate.getTime() + deltas[event.key] * dayMs)
    else if (event.key === 'PageUp' || event.key === 'PageDown') {
      const months = event.shiftKey ? 12 : 1
      focusDate = moveMonth(focusDate, event.key === 'PageUp' ? -months : months)
    } else return
    event.preventDefault()
    draw()
    focusDay()
  })

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const [hour, minute, second = 0] = time.value.split(':').map(Number)
    const result = new Date(picked)
    result.setUTCHours(hour, minute, second, 0)
    dialog.close()
    change(result)
  })
}
