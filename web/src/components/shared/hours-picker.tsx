"use client";

import { DEFAULT_HOURS, formatHours, parseHours, type DayPart } from "@/lib/utils/hours";
import { Label } from "@/components/ui/label";
import { t } from "@/lib/i18n/owner";
import { AppSelect } from "@/components/ui/app-select";

interface HoursPickerProps {
  value?: string;
  onChange: (formatted: string) => void;
}

const timeText = (hour: number, minute: number, period: string) =>
  `${hour}:${String(minute).padStart(2, "0")} ${period}`;

/** Every half hour from 12:00 AM; quarter hours saved earlier are added in place. */
function timeOptions(current: string): string[] {
  const slots: string[] = [];
  for (const period of ["AM", "PM"]) {
    for (const hour of [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) {
      for (const minute of [0, 15, 30, 45]) {
        const text = timeText(hour, minute, period);
        if (minute % 30 === 0 || text === current) slots.push(text);
      }
    }
  }
  return slots;
}

function splitTime(text: string) {
  const [clock = "", period] = text.split(" ");
  const [hour, minute] = clock.split(":").map(Number);
  return { hour: hour!, minute: minute!, period: period as DayPart };
}

/** Opening and closing time, one tap each. */
export function HoursPicker({ value, onChange }: HoursPickerProps) {
  const hours = parseHours(value) ?? DEFAULT_HOURS;
  const opens = timeText(hours.openHour, hours.openMinute, hours.openPeriod);
  const closes = timeText(hours.closeHour, hours.closeMinute, hours.closePeriod);
  const options = (current: string) => timeOptions(current).map((v) => ({ value: v, label: v }));

  return (
    <fieldset className="space-y-2 sm:col-span-2">
      <legend className="text-sm leading-none font-semibold">{t("Opening hours")}</legend>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="opens-at" className="text-xs font-medium text-muted-foreground">
            {t("Opens")}
          </Label>
          <AppSelect
            id="opens-at"
            value={opens}
            options={options(opens)}
            onValueChange={(v) => {
              const at = splitTime(v);
              onChange(formatHours({ ...hours, openHour: at.hour, openMinute: at.minute, openPeriod: at.period }));
            }}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="closes-at" className="text-xs font-medium text-muted-foreground">
            {t("Closes")}
          </Label>
          <AppSelect
            id="closes-at"
            value={closes}
            options={options(closes)}
            onValueChange={(v) => {
              const at = splitTime(v);
              onChange(formatHours({ ...hours, closeHour: at.hour, closeMinute: at.minute, closePeriod: at.period }));
            }}
          />
        </div>
      </div>
    </fieldset>
  );
}
