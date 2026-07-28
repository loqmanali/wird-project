# Wird Desktop — المرحلة الثانية (معدلة)
## إنشاء quran.db من ملفات XML + خطة الورد + حفظ التقدم والجلسات

> الهدف: تحويل ملفات القرآن الموجودة داخل المشروع إلى قاعدة SQLite محلية، ثم ربط إعداد الخطة وصفحة القراءة وحفظ آخر موضع فعليًا.

---

## تعليمات مهمة

- استخدم الواجهة الحالية كما هي، وعدّلها فقط بما يلزم للوظائف.
- لا تستخدم API خارجي لجلب القرآن.
- لا تستخدم Python.
- استخدم Node.js فقط لإنشاء `quran.db`.
- لا تضف الإشعارات أو System Tray أو Windows Task Scheduler الآن.
- لا تضف نقطة نهاية ثابتة للخطة.
- المستخدم يحدد نقطة البداية فقط.
- نهاية الجلسة هي الموضع الذي وصل إليه المستخدم فعليًا.
- استخدم Agent واحد فقط، ولا تستخدم Multi-Agent.

---

# 1. ملفات القرآن الموجودة

الملفات موجودة داخل:

```text
quran-data/
├─ quran-uthmani.xml
└─ quran-data.xml
```

### وظيفة الملفات

`quran-uthmani.xml`

يحتوي على:

- السور.
- الآيات.
- النص العثماني.

`quran-data.xml`

يحتوي على Metadata مثل:

- أسماء السور.
- عدد آيات السور.
- الصفحات.
- الأجزاء.
- الأحزاب.
- الأرباع.
- بدايات التقسيمات.

لا تعدّل الملفات الأصلية ولا تغيّر نص القرآن داخلها.

---

# 2. إنشاء quran.db

أنشئ سكربت:

```text
scripts/build-quran-db.js
```

أو:

```text
scripts/build-quran-db.ts
```

حسب لغة المشروع الحالية.

يقوم السكربت بالخطوات التالية:

1. قراءة `quran-data/quran-uthmani.xml`.
2. قراءة `quran-data/quran-data.xml`.
3. التحقق من صحة XML.
4. إنشاء قاعدة مؤقتة:
   ```text
   resources/quran.db.tmp
   ```
5. إنشاء الجداول.
6. إدخال السور والآيات.
7. ربط كل آية برقم الصفحة والجزء والحزب والربع.
8. تنفيذ فحوص السلامة.
9. عند نجاح كل الفحوص:
   ```text
   resources/quran.db
   ```
10. حذف الملف المؤقت إذا فشل البناء.

لا تكتب فوق قاعدة ناجحة سابقة قبل اكتمال جميع الفحوص.

---

# 3. مكتبات بناء قاعدة القرآن

استخدم مكتبة XML بسيطة وموثوقة مثل:

```text
fast-xml-parser
```

واستخدم SQLite المتوافق مع نسخة Electron الحالية.

يفضل استخدام:

```text
node:sqlite
```

إذا كانت نسخة Node المضمنة في Electron تدعمه.

وإلا استخدم Driver واحدًا فقط متوافقًا مع Electron.

لا تستخدم ORM.

---

# 4. أوامر package.json

أضف Scripts واضحة:

```json
{
  "scripts": {
    "quran:build": "node scripts/build-quran-db.js",
    "quran:verify": "node scripts/verify-quran-db.js"
  }
}
```

عدّل الامتدادات وأمر التشغيل إذا كان السكربت TypeScript.

أمر البناء:

```powershell
npm run quran:build
```

أمر الفحص:

```powershell
npm run quran:verify
```

---

# 5. شكل quran.db

المسار النهائي:

```text
resources/quran.db
```

## جدول `surahs`

```sql
CREATE TABLE surahs (
  number INTEGER PRIMARY KEY,
  name_ar TEXT NOT NULL,
  ayah_count INTEGER NOT NULL,
  start_global_ayah INTEGER NOT NULL,
  end_global_ayah INTEGER NOT NULL
);
```

## جدول `ayahs`

```sql
CREATE TABLE ayahs (
  global_number INTEGER PRIMARY KEY,
  surah_number INTEGER NOT NULL,
  ayah_number INTEGER NOT NULL,
  text_uthmani TEXT NOT NULL,
  page_number INTEGER NOT NULL,
  juz_number INTEGER NOT NULL,
  hizb_number INTEGER,
  quarter_number INTEGER,
  FOREIGN KEY (surah_number) REFERENCES surahs(number),
  UNIQUE (surah_number, ayah_number)
);
```

## فهارس

```sql
CREATE INDEX idx_ayahs_surah
ON ayahs(surah_number, ayah_number);

CREATE INDEX idx_ayahs_page
ON ayahs(page_number, global_number);

CREATE INDEX idx_ayahs_juz
ON ayahs(juz_number, global_number);
```

لا نحتاج جدول `pages` مستقل إذا كان `page_number` موجودًا داخل `ayahs`.

يمكن إضافته لاحقًا إذا ظهر احتياج فعلي.

---

# 6. ربط Metadata بالآيات

ملف `quran-data.xml` غالبًا يحدد بداية كل:

- صفحة.
- جزء.
- حزب.
- ربع.

يجب أن يقوم السكربت بتوزيع القيم على الآيات بالتسلسل.

مثال:

- إذا بدأت الصفحة 2 عند آية معينة، فإن كل الآيات بعدها تكون صفحة 2 حتى بداية الصفحة 3.
- نفس الفكرة للأجزاء والأحزاب والأرباع.

يجب عدم التخمين أو الاعتماد على رقم الآية فقط.

استخدم Metadata الموجودة في الملف.

---

# 7. فحوص إنشاء quran.db

يجب أن يفشل `npm run quran:build` إذا لم تتحقق هذه الشروط:

```text
عدد السور = 114
عدد الآيات = 6236
عدد الصفحات = 604
عدد الأجزاء = 30
```

وكذلك:

- لا توجد سورة مكررة.
- لا توجد آية مكررة.
- لا توجد فجوة في `global_number`.
- أول آية هي `1:1`.
- آخر آية هي `114:6`.
- نص كل آية غير فارغ.
- لا توجد قيمة صفحة أقل من 1 أو أكبر من 604.
- لا توجد قيمة جزء أقل من 1 أو أكبر من 30.
- `PRAGMA integrity_check` يعيد `ok`.
- `PRAGMA foreign_key_check` لا يعيد أخطاء.

أضف تقريرًا مختصرًا في نهاية البناء:

```text
Quran database created successfully

Surahs: 114
Ayahs: 6236
Pages: 604
Juz: 30
Output: resources/quran.db
```

---

# 8. عدم تعديل النص

يجب حفظ النص داخل:

```text
text_uthmani
```

كما ورد في `quran-uthmani.xml`.

ممنوع:

- حذف التشكيل.
- تغيير الأحرف.
- تعديل علامات الوقف.
- استخدام `.normalize()` على النص.
- دمج أو تقسيم الآيات.
- إضافة رقم الآية داخل النص.
- تصحيح النص يدويًا.
- استبدال البسملة يدويًا.

رقم الآية يعرض من الواجهة كعنصر منفصل.

---

# 9. ملف معلومات المصدر

أنشئ:

```text
quran-data/SOURCE.md
```

يحتوي على:

```text
Source: Tanzil Project
Text Type: Uthmani
Text Version: 1.1
Files:
- quran-uthmani.xml
- quran-data.xml

The Quran text must remain unchanged.
Source website:
https://tanzil.net
```

وأضف إشعار المصدر داخل صفحة الإعدادات لاحقًا:

```text
نص القرآن الكريم: Tanzil Project — Uthmani 1.1
```

---

# 10. فتح quran.db داخل Electron

افتح القاعدة في Main Process فقط.

المسار أثناء التطوير:

```text
resources/quran.db
```

المسار بعد Packaging يعتمد على:

```text
process.resourcesPath
```

يجب فتح القاعدة:

```text
read-only
```

ولا تسمح بأي:

- INSERT
- UPDATE
- DELETE
- CREATE
- DROP

لا تجعل React تصل إلى SQLite مباشرة.

---

# 11. قاعدة المستخدم user.db

تنشأ داخل:

```text
%APPDATA%\Wird\user.db
```

الجداول المطلوبة:

```text
reading_plan
reading_times
reading_progress
reading_sessions
settings
```

## `reading_plan`

- `id`
- `start_type`
- `start_surah`
- `start_ayah`
- `start_page`
- `sessions_per_day`
- `repeat_mode`
- `repeat_days`
- `active`
- `created_at`
- `updated_at`

## `reading_times`

- `id`
- `plan_id`
- `session_order`
- `start_time`
- `duration_minutes`

## `reading_progress`

- `plan_id`
- `current_surah`
- `current_ayah`
- `current_page`
- `current_global_ayah`
- `updated_at`

## `reading_sessions`

- `id`
- `plan_id`
- `scheduled_date`
- `scheduled_time`
- `duration_minutes`
- `started_at`
- `completed_at`
- `start_surah`
- `start_ayah`
- `start_page`
- `start_global_ayah`
- `end_surah`
- `end_ayah`
- `end_page`
- `end_global_ayah`
- `status`

الحالات:

```text
scheduled
in_progress
completed
skipped
```

## `settings`

- `theme`
- `quran_font_size`
- `show_ayah_numbers`
- `last_opened_page`

---

# 12. إعداد خطة الورد

عدّل شاشة إعداد الخطة لتحتوي على:

## عدد الجلسات اليومية

```text
1
2
3
4
5
```

## نقطة البداية

```text
بداية القرآن
صفحة محددة
سورة وآية محددة
```

لا يوجد:

```text
نقطة نهاية
إلى صفحة
إلى سورة
إلى آية
```

## مواعيد الجلسات

لكل جلسة:

- وقت البدء.
- مدة الجلسة.

خيارات المدة:

```text
10 دقائق
15 دقيقة
20 دقيقة
30 دقيقة
45 دقيقة
60 دقيقة
مدة مخصصة
```

كل جلسة يمكن أن تكون مدتها مختلفة.

## أيام التكرار

```text
كل أيام الأسبوع
أيام محددة
```

---

# 13. حفظ الخطة

عند الضغط على:

```text
حفظ الخطة
```

يتم:

1. التحقق من البيانات.
2. حفظ `reading_plan`.
3. حفظ `reading_times`.
4. تحديد آية البداية من `quran.db`.
5. إنشاء `reading_progress`.
6. جعل الخطة نشطة.
7. نقل المستخدم إلى صفحة القراءة.

إذا كانت البداية من صفحة:

- استخدم أول آية داخل الصفحة.

إذا كانت البداية من سورة وآية:

- ابحث عن `global_number` الخاص بها.

---

# 14. صفحة القراءة

تعرض:

- اسم السورة.
- رقم الصفحة.
- آيات الصفحة.
- نقطة بداية الجلسة.
- مدة الجلسة.
- الوقت المتبقي.

قبل البدء:

```text
[ ابدأ الجلسة ]
```

أثناء الجلسة:

```text
[ حفظ والخروج ]
[ إنهاء الجلسة ]
```

عند انتهاء الوقت:

```text
انتهى وقت الجلسة

[ إنهاء وحفظ الموضع ]
[ متابعة القراءة ]
```

لا تغلق الصفحة تلقائيًا.

---

# 15. حفظ موضع الوصول

كل آية تكون قابلة للتحديد.

عند الضغط عليها تصبح:

```text
موضع الوصول الحالي
```

وعند إنهاء الجلسة يظهر:

```text
وصلت إلى:
سورة البقرة — الآية 25
الصفحة 5

[ تعديل الموضع ]
[ حفظ وإنهاء ]
```

بعد الحفظ:

1. تحفظ نهاية الجلسة.
2. تحدث `reading_progress`.
3. تصبح الآية التالية هي بداية الجلسة التالية.
4. تتحول الجلسة إلى `completed`.

إذا كانت آخر آية في سورة:

- انتقل إلى أول آية في السورة التالية.

إذا كانت `114:6`:

- اعرض أن المستخدم وصل إلى نهاية القرآن.
- لا تنشئ موضعًا بعده تلقائيًا.
- لا تعيد البداية إلا بقرار المستخدم.

---

# 16. الجلسة الحالية

لا نحتاج Scheduler حقيقي في هذه المرحلة.

عند فتح التطبيق:

- اقرأ خطة اليوم.
- اعرض أقرب جلسة.
- إذا حان وقتها، اعرضها كجلسة حالية.
- إذا لم يحن الوقت، اعرض الجلسة القادمة.
- اسمح بالبدء اليدوي قبل الموعد.

لا تستخدم Windows Notifications الآن.

---

# 17. صفحة الإعدادات

اربط:

- عرض الخطة.
- تعديل الخطة.
- المظهر.
- حجم خط القرآن.
- إظهار أرقام الآيات.
- إعادة تعيين بيانات الورد.

إعادة التعيين تحذف:

- الخطة.
- المواعيد.
- التقدم.
- الجلسات.

ولا تحذف:

- `quran.db`.
- ملفات XML.
- إعداد المظهر إلا باختيار مستقل.

---

# 18. صفحة الإحصائيات

الإحصائيات المطلوبة:

- الجلسات المكتملة.
- الجلسات غير المكتملة.
- مجموع دقائق القراءة.
- عدد أيام القراءة.
- آخر موضع.
- عدد الآيات المقروءة.
- عدد الصفحات التي مر بها المستخدم تقريبًا.

لا تضف رسومًا معقدة.

---

# 19. IPC

لا تجعل React تصل إلى SQLite مباشرة.

Bridge مقترحة:

```text
window.wird.quran.getSurahs()
window.wird.quran.getPage()
window.wird.quran.getAyah()
window.wird.quran.getNextAyah()

window.wird.plan.get()
window.wird.plan.save()
window.wird.plan.reset()

window.wird.session.getToday()
window.wird.session.start()
window.wird.session.complete()
window.wird.session.saveProgress()

window.wird.statistics.get()

window.wird.settings.get()
window.wird.settings.update()
```

يجب:

- التحقق من المدخلات.
- عدم كشف `ipcRenderer`.
- عدم السماح بـSQL حر.
- عدم إرسال مسارات الملفات إلى React.

---

# 20. هيكل الملفات المقترح

```text
project/
├─ quran-data/
│  ├─ quran-uthmani.xml
│  ├─ quran-data.xml
│  └─ SOURCE.md
├─ resources/
│  └─ quran.db
├─ scripts/
│  ├─ build-quran-db.js
│  └─ verify-quran-db.js
├─ electron/
│  ├─ main.ts
│  ├─ preload.ts
│  ├─ database/
│  │  ├─ quran-database.ts
│  │  ├─ user-database.ts
│  │  └─ schema.ts
│  ├─ services/
│  │  ├─ plan-service.ts
│  │  ├─ session-service.ts
│  │  ├─ progress-service.ts
│  │  └─ statistics-service.ts
│  └─ ipc/
│     ├─ quran-ipc.ts
│     ├─ plan-ipc.ts
│     ├─ session-ipc.ts
│     └─ settings-ipc.ts
└─ src/
```

عدّل الامتدادات حسب لغة المشروع.

---

# 21. الاختبارات المطلوبة

1. قراءة `quran-uthmani.xml`.
2. قراءة `quran-data.xml`.
3. إنشاء `resources/quran.db`.
4. التحقق من 114 سورة.
5. التحقق من 6236 آية.
6. التحقق من 604 صفحات.
7. التحقق من 30 جزءًا.
8. تشغيل البرنامج دون إنترنت.
9. فتح `quran.db` للقراءة فقط.
10. إنشاء `user.db`.
11. حفظ خطة بجلسة واحدة.
12. حفظ خطة بثلاث جلسات بمدد مختلفة.
13. البداية من صفحة.
14. البداية من سورة وآية.
15. بدء جلسة.
16. تحديد آخر آية.
17. إنهاء الجلسة.
18. بداية الجلسة التالية من الآية التالية.
19. إغلاق التطبيق أثناء جلسة ثم استكمالها.
20. تعديل الخطة.
21. إعادة تعيين بيانات الورد.
22. ظهور الإحصائيات.
23. Production build دون API خارجي.
24. عدم استخدام Python.

---

# معايير النجاح

تعتبر المرحلة ناجحة عندما:

- يتم بناء `quran.db` من الملفين الموجودين.
- لا يتم تعديل النص.
- يعمل القرآن دون إنترنت.
- تزال جميع استدعاءات API الخارجية.
- يمكن إنشاء خطة من نقطة بداية فقط.
- لكل جلسة وقت ومدة مستقلة.
- يمكن بدء وإنهاء جلسة.
- يتم حفظ آخر آية وصل إليها المستخدم.
- الجلسة التالية تبدأ من الموضع الصحيح.
- البيانات تبقى بعد إغلاق التطبيق.
- الإحصائيات الأساسية تعمل.
- لا توجد إشعارات أو Tray أو Task Scheduler.
- لا يوجد Python.

---

# تقرير التنفيذ المطلوب

بعد التنفيذ أعطني:

- الحزم المثبتة.
- الملفات المضافة والمعدلة.
- نتيجة `npm run quran:build`.
- نتيجة `npm run quran:verify`.
- أعداد السور والآيات والصفحات والأجزاء.
- حجم `quran.db`.
- شكل جداول `quran.db`.
- شكل جداول `user.db`.
- مسار `user.db`.
- طريقة ربط Metadata بالآيات.
- طريقة حفظ آخر موضع.
- قنوات IPC.
- نتائج الاختبارات.
- نتيجة Production build.
- تأكيد إزالة API الخارجي.
- تأكيد عدم تعديل نص القرآن.
- تأكيد عدم إضافة الإشعارات أو Tray.
- تأكيد عدم استخدام Python.

---

# التوقف

بعد نجاح هذه المرحلة توقف.

لا تبدأ الإشعارات أو System Tray أو Windows Task Scheduler أو ملف التثبيت النهائي قبل المراجعة.
