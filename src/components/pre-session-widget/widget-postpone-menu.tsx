import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { toArabicDigits } from '@/components/ornaments'

export function WidgetPostponeMenu({
  onPostpone,
  onCancel,
}: {
  onPostpone: (until: string) => Promise<void>
  onCancel: () => void
}) {
  const [custom, setCustom] = useState('')
  return (
    <div className="pre-widget-postpone">
      <div className="pre-widget-delay-grid">
        {[10, 15, 30, 60].map((minutes) => (
          <Button
            key={minutes}
            size="sm"
            variant="outline"
            onClick={() => void onPostpone(new Date(Date.now() + minutes * 60_000).toISOString())}
          >
            {toArabicDigits(minutes)} دقيقة
          </Button>
        ))}
      </div>
      <div className="pre-widget-custom">
        <input
          type="datetime-local"
          value={custom}
          onChange={(event) => setCustom(event.target.value)}
          aria-label="وقت التأجيل المخصص"
        />
        <Button
          size="sm"
          disabled={!custom}
          onClick={() => void onPostpone(new Date(custom).toISOString())}
        >
          اختيار
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>رجوع</Button>
      </div>
    </div>
  )
}
