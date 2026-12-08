import { useEffect, useState } from "react"

/**
 * A CSS media query as React state. Used where a component has to know the
 * breakpoint itself — a meter's cell count cannot come from CSS, because the
 * number of glyphs decides how wide the box is.
 */
export function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof matchMedia === "function" ? matchMedia(query).matches : false)
  useEffect(() => {
    if (typeof matchMedia !== "function") return
    const mql = matchMedia(query)
    const onChange = () => setMatches(mql.matches)
    onChange()
    mql.addEventListener("change", onChange)
    return () => mql.removeEventListener("change", onChange)
  }, [query])
  return matches
}

/** Phone-width layout: the fleet row stacks and the meters lose a few cells. */
export const useNarrow = () => useMedia("(max-width: 820px)")
