# تصحيح المرحلة الخامسة — مطابقة تخطيط صفحات مصحف المدينة

> المطلوب ليس مجرد `text-align: justify`. المطلوب إعادة بناء عرض الصفحة وفق الأسطر الأصلية لمصحف المدينة، بحيث تبقى الكلمات في نفس السطر والترتيب مهما تغيّر حجم النافذة.

---

## المشكلة الحالية

العرض الحالي يجلب الآيات الموجودة في الصفحة ثم يترك المتصفح يوزع النص ويكسر الأسطر حسب عرض العنصر.

هذا يؤدي إلى:

- اختلاف عدد الأسطر.
- انتقال كلمات بين الأسطر.
- اختلاف مواضع أرقام الآيات.
- عدم تطابق الصفحة مع المصحف الورقي.
- تغيّر الترتيب عند تغيير حجم النافذة.

ممنوع محاولة حل ذلك فقط باستخدام:

```css
text-align: justify;
```

لأن `justify` يوزع المسافات داخل الأسطر التي أنشأها المتصفح، لكنه لا يعرف مواضع الأسطر الأصلية للمصحف.

---

# 1. المحافظة على قاعدة القرآن الحالية

احتفظ بـ:

```text
resources/quran.db
```

كمصدر النص الأساسي ومنطق:

- السور.
- الآيات.
- الصفحات.
- التقدم.
- اختيار موضع الوصول.

لا تعدّل نصوص جدول `ayahs`.

يمكن إضافة جداول تخطيط جديدة، أو إنشاء قاعدة مستقلة:

```text
resources/mushaf-layout.db
```

الأفضل فصل بيانات التخطيط عن النص الأساسي حتى لا يتم المساس بالقاعدة الحالية.

---

# 2. بيانات التخطيط المطلوبة

نحتاج بيانات على مستوى **الكلمة** وليس الآية فقط.

كل كلمة تحتاج:

```text
verse_key
surah_number
ayah_number
word_position
page_number
line_number
char_type
code_v2
text_qpc_hafs
```

الحقول الأساسية للمطابقة:

- `page_number`: رقم صفحة المصحف.
- `line_number`: رقم السطر داخل الصفحة.
- `word_position`: ترتيب الكلمة داخل الآية.
- `code_v2`: رمز الكلمة المستخدم مع خط QCF V2 الخاص بالصفحة.
- `verse_key`: لربط الكلمة بالآية الموجودة في `quran.db`.

استخدم مصدرًا موثوقًا يوفر Word Layout Metadata وخطوط QCF V2.

لا تحاول استنتاج `line_number` من طول النص أو عرض العنصر.

---

# 3. الجداول المقترحة

## `mushaf_words`

```sql
CREATE TABLE mushaf_words (
  id INTEGER PRIMARY KEY,
  verse_key TEXT NOT NULL,
  surah_number INTEGER NOT NULL,
  ayah_number INTEGER NOT NULL,
  word_position INTEGER NOT NULL,
  page_number INTEGER NOT NULL,
  line_number INTEGER NOT NULL,
  char_type TEXT NOT NULL,
  code_v2 TEXT NOT NULL,
  text_fallback TEXT,
  UNIQUE (verse_key, word_position)
);
```

## `mushaf_pages`

```sql
CREATE TABLE mushaf_pages (
  page_number INTEGER PRIMARY KEY,
  line_count INTEGER NOT NULL,
  font_file TEXT NOT NULL
);
```

## Indexes

```sql
CREATE INDEX idx_mushaf_words_page_line
ON mushaf_words(page_number, line_number, id);

CREATE INDEX idx_mushaf_words_verse
ON mushaf_words(verse_key, word_position);
```

---

# 4. خطوط QCF V2

التخطيط المطابق يحتاج خط الصفحة نفسها.

كل صفحة تستخدم خطًا مستقلًا مثل:

```text
public/quran-fonts/v2/
├─ p1.woff2
├─ p2.woff2
├─ ...
└─ p604.woff2
```

أو داخل Resources إذا كان مسار Packaging الحالي أنسب.

عند عرض الصفحة 5 مثلًا:

```css
@font-face {
  font-family: "QCF-Page-5";
  src: url("/quran-fonts/v2/p5.woff2") format("woff2");
  font-display: block;
}
```

ويستخدم `code_v2` بدل النص العثماني العادي داخل العرض المطابق.

احتفظ بنص `quran.db` كـFallback وللتحقق والبحث والمنطق، ولا تستبدله.

---

# 5. بناء الصفحة بالأسطر الأصلية

لا ترسم الصفحة كقائمة آيات.

الخطوات الصحيحة:

1. اجلب جميع كلمات الصفحة.
2. حافظ على ترتيبها القادم من المصدر.
3. اجمعها حسب `line_number`.
4. أنشئ عنصرًا مستقلًا لكل سطر.
5. اعرض كلمات السطر فقط داخله.
6. امنع انتقال أي كلمة إلى سطر آخر.

مثال منطقي:

```ts
const lines = groupWordsByLine(words);

return lines.map((line) => (
  <MushafLine
    key={line.lineNumber}
    lineNumber={line.lineNumber}
    words={line.words}
  />
));
```

---

# 6. شبكة الصفحة

أنشئ الصفحة كمساحة ثابتة النسب، وليس Container يتغير تخطيطه.

مثال:

```css
.mushaf-page-canvas {
  aspect-ratio: 2 / 3;
  display: grid;
  grid-template-rows: repeat(15, minmax(0, 1fr));
  overflow: hidden;
}
```

استخدم عدد الأسطر الفعلي من `mushaf_pages`.

كل سطر:

```css
.mushaf-line {
  direction: rtl;
  display: flex;
  align-items: center;
  white-space: nowrap;
  overflow: visible;
  min-width: 0;
}
```

ممنوع:

```css
flex-wrap: wrap;
white-space: normal;
```

---

# 7. توزيع السطر

لا تستخدم قاعدة واحدة عمياء لكل الأسطر.

يجب دعم أنواع الأسطر:

```text
normal
centered
surah-header
bismillah
```

## السطر العادي

يملأ عرض السطر حسب بيانات المصحف.

```css
.mushaf-line--normal {
  justify-content: space-between;
}
```

## السطر القصير أو الخاص

```css
.mushaf-line--centered,
.mushaf-line--bismillah,
.mushaf-line--surah-header {
  justify-content: center;
}
```

يجب أخذ نوع السطر من بيانات تخطيط موثوقة إن كانت متوفرة.

لا تحدد نوعه اعتمادًا فقط على عدد الكلمات إلا كـFallback موثق ومختبر.

---

# 8. ممنوع إعادة تدفق الصفحة عند Responsive

للحفاظ على نفس التقسيم:

- لا تغيّر أماكن كسر الأسطر.
- لا تغيّر عدد الأسطر.
- لا تجعل الكلمات تنتقل.
- لا تعيد ترتيب الصفحة للشاشات الصغيرة.

بدل ذلك:

## شاشة واسعة

اعرض صفحتين بالحجم المناسب.

## شاشة صغيرة

اعرض صفحة واحدة.

لكن داخل الصفحة نفسها:

- يبقى التخطيط ثابتًا.
- يتم تصغير الصفحة كاملة بصورة متناسبة.
- يتم الحفاظ على `aspect-ratio`.
- يبقى كل سطر كما هو.

Responsive يغير **حجم الصفحة وعدد الصفحات الظاهرة** فقط، وليس تخطيط الكلمات داخل الصفحة.

---

# 9. الصفحتان الأولى والثانية

الصفحتان 1 و2 لهما تصميم خاص عن الصفحات العادية.

يجب:

- عدم إجبارهما على نفس Grid العادي إذا كانت بيانات التخطيط مختلفة.
- احترام توزيع الفاتحة.
- احترام بداية سورة البقرة.
- استخدام Template أو Metadata خاصة عند الحاجة.

اختبرهما منفصلًا.

---

# 10. ربط الكلمات بالآيات

مع أن العرض يتم كلمة بكلمة، يبقى التفاعل على مستوى الآية.

عند الضغط على كلمة:

1. اقرأ `verse_key`.
2. حدد جميع كلمات الآية نفسها.
3. اجعل الآية هي «آخر موضع».
4. استخدم بيانات `quran.db` لحفظ:
   - السورة.
   - الآية.
   - الصفحة.
   - الرقم العالمي.

لا تحفظ Word ID كموضع تقدم أساسي.

---

# 11. عدم تغيير النص

- لا تعدّل `quran.db`.
- لا تغيّر XML الحالي.
- لا تستخدم `normalize()`.
- لا تعيد كتابة نص الآيات.
- لا تستخدم QCF كبديل لبيانات الآية الأساسية.
- QCF مخصص للعرض فقط.
- عند فشل تحميل خط الصفحة، اعرض Error واضحًا أو Fallback موثقًا، ولا تعرض رموز `code_v2` بخط خاطئ.

---

# 12. Offline وPackaging

التطبيق يجب أن يبقى Offline.

لذلك:

- بيانات Word Layout تُجهز أثناء التطوير أو Build.
- الخطوط المطلوبة تُضمّن محليًا.
- لا يتم استدعاء API عند تشغيل المستخدم.
- لا يتم تحميل الخطوط من CDN وقت التشغيل.
- تحقق من وجود جميع صفحات 1–604 داخل نسخة Production.

أضف فحص Packaging يفشل إذا كان ملف خط صفحة مفقودًا.

---

# 13. IPC

أضف استدعاء محدودًا مثل:

```text
window.wird.mushaf.getPageLayout(pageNumber)
window.wird.mushaf.getPagesLayout([page1, page2])
```

النتيجة تحتوي:

```ts
{
  pageNumber,
  lineCount,
  fontName,
  lines: [
    {
      lineNumber,
      lineType,
      words: [
        {
          verseKey,
          wordPosition,
          charType,
          codeV2,
          fallbackText
        }
      ]
    }
  ]
}
```

لا تكشف SQL أو مسارات النظام أو `ipcRenderer`.

---

# 14. الملفات المقترحة

```text
resources/
├─ quran.db
└─ mushaf-layout.db

public/
└─ quran-fonts/
   └─ v2/
      ├─ p1.woff2
      └─ ... p604.woff2

electron/
├─ database/
│  └─ mushaf-layout-database.ts
└─ ipc/
   └─ mushaf-layout-ipc.ts

src/components/mushaf/
├─ mushaf-page-canvas.tsx
├─ mushaf-line.tsx
├─ mushaf-word.tsx
├─ mushaf-page-font.ts
└─ mushaf-spread.tsx
```

---

# 15. اختبارات المطابقة

اختبر بصريًا صفحات متنوعة، على الأقل:

```text
1
2
3
5
50
100
200
300
400
500
604
```

لكل صفحة تحقق من:

- عدد الأسطر.
- أول كلمة في كل سطر.
- آخر كلمة في كل سطر.
- مواضع أرقام الآيات.
- فواصل السور.
- البسملة.
- عدم وجود Word wrapping.
- عدم وجود كلمة انتقلت لسطر آخر.
- مطابقة Screenshot مع مرجع الصفحة.

اختبر:

- 1920×1080.
- 1366×768.
- 900px.
- Scaling 125%.
- Scaling 150%.
- Light.
- Dark.

يجب أن يغيّر Responsive حجم الصفحة فقط، لا ترتيبها الداخلي.

---

# معايير النجاح

تعتبر عملية التصحيح ناجحة عندما:

- لا يعتمد تخطيط الصفحة على Browser text wrapping.
- كل كلمة تحمل `line_number`.
- كل صفحة تستخدم خط QCF V2 الخاص بها.
- كل سطر يعرض نفس كلمات السطر المرجعي.
- لا تتغير الأسطر عند تغيير حجم الشاشة.
- الصفحة الواسعة تعرض صفحتين.
- الشاشة الصغيرة تعرض صفحة واحدة بنفس التخطيط.
- تحديد الآيات وحفظ التقدم يبقيان يعملان.
- لا يتغير نص القرآن.
- التطبيق يعمل Offline.
- Production build يحتوي بيانات التخطيط وجميع الخطوط.

---

# تقرير التنفيذ المطلوب

بعد التنفيذ أعطني:

- مصدر بيانات Word Layout.
- عدد الكلمات المستوردة.
- عدد الصفحات.
- عدد ملفات الخطوط.
- Schema قاعدة التخطيط.
- طريقة Grouping حسب `line_number`.
- طريقة تحميل خط الصفحة.
- Screenshots مقارنة للصفحات:
  - 1
  - 5
  - 100
  - 604
- نتائج اختبارات Responsive.
- نتيجة Production build.
- تأكيد عدم تعديل `quran.db`.
- تأكيد عدم تعديل نص القرآن.
- تأكيد عدم وجود Runtime API أو CDN.
