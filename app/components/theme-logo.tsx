"use client"

import { useTheme } from "next-themes"
import { useEffect, useState } from "react"

export function ThemeLogo() {
  const { theme } = useTheme()
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  if (!mounted) {
    // Return light theme text by default to avoid hydration mismatch
    return (
      <span className="text-2xl font-bold text-gray-900">
        Open Lovable
      </span>
    )
  }

  return (
    <span className={`text-2xl font-bold transition-colors ${
      theme === "dark" ? "text-white" : "text-gray-900"
    }`}>
      Open Lovable
    </span>
  )
}
