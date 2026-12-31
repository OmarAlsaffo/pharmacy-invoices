# قوائم الصيدلية
موقع ثابت (GitHub Pages) لقوائم المذاخر: إدخال، جرد، تسديد، مرتجعات، إحصائيات، وحسابات موظفين.

- `index.html` و`app.js`: الواجهة. `config.js`: رابط المشروع والمفتاح العام.
- `supabase/schema.sql`: قسم `invoices` والدوال `public.invoices_*` وقواعد التخزين. مشروع Supabase مشترك ويا برنامج العروض، فلا تلمس غير هذا القسم.
- `supabase/functions/invoices-staff`: إضافة الموظفين وكلمات السر والإيقاف.
- `supabase/reads.sql` و`supabase/functions/invoices-read`: القراءة التلقائية للصور عبر Claude API. تحتاج السر `ANTHROPIC_API_KEY`، والحد اليومي 50 ويتغير بـ `INVOICES_DAILY_LIMIT`.
- `vendor/`: supabase-js 2.49.4، xlsx 0.18.5، pdf.js 3.11.174.
