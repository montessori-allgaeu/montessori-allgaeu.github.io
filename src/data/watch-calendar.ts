import { today } from "./calendar";

/** Also refresh long-lived tabs and pages restored from the browser cache. */
export function watchCalendar(update: (day: string) => void) {
  let lastDay: string;
  let timer: number;
  const refresh = () => {
    const day = today();
    if (day !== lastDay) {
      lastDay = day;
      update(day);
    }
    // Berlin midnight is always on a whole UTC hour, including around DST changes.
    const hour = 3_600_000;
    window.clearTimeout(timer);
    timer = window.setTimeout(refresh, hour - (Date.now() % hour));
  };
  refresh();
  window.addEventListener("pageshow", refresh);
  document.addEventListener("visibilitychange", refresh);
  return () => {
    window.clearTimeout(timer);
    window.removeEventListener("pageshow", refresh);
    document.removeEventListener("visibilitychange", refresh);
  };
}
