"use client";

import { CalendarPlus } from "lucide-react";

export function AddToCalendar({ title, description, date, startTime, endTime, venue }: { title: string; description: string; date: string; startTime: string; endTime?: string; venue: string }) {
  const start = `${date.replaceAll("-", "")}T${startTime.replace(":", "")}00`;
  const end = `${date.replaceAll("-", "")}T${(endTime ?? startTime).replace(":", "")}00`;
  const url = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${start}/${end}&details=${encodeURIComponent(description)}&location=${encodeURIComponent(venue)}&ctz=Asia/Kolkata`;
  return <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 hover:underline dark:text-champagne"><CalendarPlus size={14} />Add to calendar</a>;
}
