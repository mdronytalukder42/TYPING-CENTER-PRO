-- TYPING CENTER PRO - System Reference Seed (003_seed.sql)
-- STRICT RULE: Contains ONLY static system lookup tables (roles, permissions, categories, default settings).
-- ZERO fake users, ZERO fake staff, ZERO fake customers, ZERO fake balances or transactions.

INSERT INTO public.roles (code, name, description) VALUES
  ('OWNER', 'Owner / Super Admin', 'Full system, accounting, staff, and audit access'),
  ('ADMIN', 'Administrator', 'Configurable administrative access based on assigned module permissions'),
  ('MANAGER', 'Operations Manager', 'Daily operations, invoicing, staff performance, permitted approvals'),
  ('CASHIER', 'Front Desk Cashier', 'POS billing, customer management, payment collection'),
  ('STAFF', 'Typing Staff', 'Personal cash ledger, own sales, personal cards, online payments, transfers')
ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description;

INSERT INTO public.permissions (role_code, permission_key) VALUES
  ('OWNER', '*'),
  ('ADMIN', 'dashboard'), ('ADMIN', 'pos'), ('ADMIN', 'sales'), ('ADMIN', 'invoices'),
  ('ADMIN', 'customers'), ('ADMIN', 'staff'), ('ADMIN', 'staffCash'), ('ADMIN', 'staffCards'),
  ('ADMIN', 'onlinePayments'), ('ADMIN', 'cashTransfers'), ('ADMIN', 'income'), ('ADMIN', 'expenses'),
  ('ADMIN', 'services'), ('ADMIN', 'applications'), ('ADMIN', 'banks'), ('ADMIN', 'reports'),
  ('ADMIN', 'performance'),
  ('MANAGER', 'dashboard'), ('MANAGER', 'pos'), ('MANAGER', 'sales'), ('MANAGER', 'invoices'),
  ('MANAGER', 'customers'), ('MANAGER', 'staff'), ('MANAGER', 'staffCash'), ('MANAGER', 'staffCards'),
  ('MANAGER', 'onlinePayments'), ('MANAGER', 'cashTransfers'), ('MANAGER', 'income'), ('MANAGER', 'expenses'),
  ('MANAGER', 'services'), ('MANAGER', 'applications'), ('MANAGER', 'banks'), ('MANAGER', 'reports'),
  ('MANAGER', 'performance'),
  ('CASHIER', 'dashboard'), ('CASHIER', 'pos'), ('CASHIER', 'sales'), ('CASHIER', 'customers'),
  ('CASHIER', 'staffCash'), ('CASHIER', 'onlinePayments'), ('CASHIER', 'cashTransfers'), ('CASHIER', 'expenses'),
  ('CASHIER', 'services'), ('CASHIER', 'applications'),
  ('STAFF', 'dashboard'), ('STAFF', 'pos'), ('STAFF', 'sales'), ('STAFF', 'invoices'),
  ('STAFF', 'customers'), ('STAFF', 'staffCash'), ('STAFF', 'staffCards'), ('STAFF', 'onlinePayments'),
  ('STAFF', 'cashTransfers'), ('STAFF', 'expenses'), ('STAFF', 'services'), ('STAFF', 'applications'),
  ('STAFF', 'reports')
ON CONFLICT (role_code, permission_key) DO NOTHING;

INSERT INTO public.service_categories (code, name_en, name_ar, sort_order) VALUES
  ('GOV', 'Government & Hukoomi', 'الخدمات الحكومية وحكومي', 1),
  ('MOI', 'MOI & Immigration', 'وزارة الداخلية والهجرة', 2),
  ('PASS', 'Passport Services', 'خدمات الجوازات', 3),
  ('PRO', 'Company & PRO', 'تأسيس الشركات والمندوب', 4),
  ('BANK', 'Banking & WPS', 'البنوك وحماية الأجور', 5),
  ('HR', 'HR & Labour', 'الموارد البشرية والعمل', 6),
  ('TYPE', 'Typing & Document', 'الطباعة والمستندات', 7),
  ('DESIGN', 'Design & Business Services', 'التصميم وخدمات الأعمال', 8)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.expense_categories (name_en, name_ar) VALUES
  ('Office Rent', 'إيجار المكتب'),
  ('Staff Salary', 'رواتب الموظفين'),
  ('Staff Advance', 'سلف الموظفين'),
  ('Internet', 'الإنترنت'),
  ('Electricity', 'الكهرباء'),
  ('Stationery', 'القرطاسية'),
  ('Transportation', 'المواصلات'),
  ('Tea and Food', 'الشاي والضيافة'),
  ('Office Maintenance', 'صيانة المكتب'),
  ('Other Expenses', 'مصروفات أخرى')
ON CONFLICT (name_en) DO NOTHING;

INSERT INTO public.settings (
  company_name_en,
  company_name_ar,
  cr_number,
  address_en,
  address_ar,
  phone,
  email,
  currency,
  invoice_prefix
)
SELECT
  'TYPING CENTER PRO',
  'مركز الطباعة المحترف',
  '',
  'Doha, Qatar',
  'الدوحة، قطر',
  '',
  '',
  'QAR',
  'INV-2026-'
WHERE NOT EXISTS (SELECT 1 FROM public.settings);

-- Standard Qatar Typing Center Services Catalog (Static Reference Catalog — Zero Fake Transactions)
WITH seed_services (serial_no, cat_code, name_en, name_ar, gov_fee, svc_charge, addl_charge, commission, description) AS (
  VALUES
    (1,  'GOV',    'Hukoomi Portal Account & Service Application',          'طلب خدمات بوابة حكومي',                      0,    30,  0, 3,  'Hukoomi digital portal typing & online submission'),
    (2,  'GOV',    'Hamad Health Card (New / Renewal)',                    'البطاقة الصحية (جديد / تجديد)',              100,  30,  0, 3,  'PHCC / Hamad Medical Health Card application typing'),
    (3,  'GOV',    'Kahramaa Electricity & Water Connection / Clearance',  'توصيل أو براءة ذمة كهرماء',                  0,    40,  0, 4,  'Kahramaa move-in, move-out, and clearance request'),
    (4,  'GOV',    'Baladiya Rental Contract Attestation (Tawtheeq)',      'تصديق عقد الإيجار (البلدية)',                100,  50,  0, 5,  'Municipality lease contract registration & typing'),
    (5,  'GOV',    'MOFA Document Attestation Preparation',                'تجهيز معاملة تصديق الخارجية',               100,  50,  0, 5,  'Ministry of Foreign Affairs attestation form & booking'),
    (6,  'GOV',    'Traffic / Istimara Renewal & Violation Printout',      'تجديد استمارة المركبة وكشف المخالفات',       100,  35,  0, 3,  'Fahes / Traffic vehicle registration & violation inquiry'),
    (7,  'GOV',    'Medical Commission Appointment & Form',                'موعد واستمارة القومسيون الطبي',               100,  30,  0, 3,  'Medical Commission booking & barcode form typing'),
    (8,  'GOV',    'Fingerprinting / CEID Appointment Typing',             'موعد البصمة والأدلة الجنائية',               0,    25,  0, 2,  'MOI Criminal Evidence & Information Department booking'),

    (9,  'MOI',    'QID Renewal Application (1 Year)',                     'تجديد البطاقة الشخصية (سنة)',                500,  50,  0, 5,  'Metrash2 QID residence permit renewal'),
    (10, 'MOI',    'New Residence Permit (RP) Stamping & QID',             'إصدار إقامة وبطاقة شخصية جديدة',            500,  60,  0, 6,  'Initial residency stamping & QID issuance typing'),
    (11, 'MOI',    'Family Visit Visa Application',                        'طلب تأشيرة زيارة عائلية',                    200,  75,  0, 8,  'Family visit visa typing & Metrash2 upload'),
    (12, 'MOI',    'Family Residence Visa Sponsorship',                    'طلب إقامة عائلية (استقدام أسرة)',            200,  100, 0, 10, 'Family RP sponsorship file preparation & submission'),
    (13, 'MOI',    'Work / Employment Visa Application',                   'طلب تأشيرة عمل جديدة',                       300,  75,  0, 8,  'Company work visa typing & Metrash2 submission'),
    (14, 'MOI',    'Business / Tourist Visa Application',                  'طلب تأشيرة عمل مؤقتة / سياحية',              200,  60,  0, 6,  'Short-term business or Hayya visa application'),
    (15, 'MOI',    'Visa Extension (Visit / Tourist)',                     'تمديد تأشيرة الزيارة',                        200,  40,  0, 4,  'Monthly visit visa extension via MOI portal'),
    (16, 'MOI',    'Exit Permit / Return Permit (Outside > 6 Months)',     'تصريح خروج أو عودة',                         500,  50,  0, 5,  'MOI return permit or exit permit typing'),
    (17, 'MOI',    'Sponsor Transfer / Change Employer NOC',               'نقل كفالة / تغيير جهة العمل',                1000, 100, 0, 10, 'Employer change & sponsorship transfer typing'),
    (18, 'MOI',    'Residence Permit Cancellation',                        'إلغاء الإقامة',                               0,    40,  0, 4,  'Final exit / RP cancellation via Metrash2'),
    (19, 'MOI',    'Police Clearance Certificate (PCC)',                   'شهادة حسن السيرة والسلوك',                    10,   40,  0, 4,  'MOI good conduct / police clearance application'),
    (20, 'MOI',    'Lost / Damaged QID Replacement',                       'بدل فاقد أو تالف للبطاقة الشخصية',           200,  40,  0, 4,  'Lost QID police report & replacement card typing'),
    (21, 'MOI',    'National Address Registration (Metrash2)',             'تسجيل العنوان الوطني',                       0,    20,  0, 2,  'MOI National Address update on Metrash2'),

    (22, 'PASS',   'Passport Renewal Form Typing',                         'طباعة استمارة تجديد جواز السفر',             0,    40,  0, 4,  'Embassy online passport renewal form & slot booking'),
    (23, 'PASS',   'Newborn Passport & Birth Registration Form',           'استمارة جواز المولود الجديد',                0,    60,  0, 6,  'Newborn birth registration & first passport typing'),
    (24, 'PASS',   'Embassy Appointment & VFS Application',                'حجز موعد السفارة وطلب التأشيرة',             0,    50,  0, 5,  'Embassy / VFS Global appointment & form preparation'),
    (25, 'PASS',   'KSA / GCC Visa Application Typing',                    'طلب تأشيرة السعودية / دول الخليج',           400,  100, 0, 10, 'Saudi / GCC e-Visa & Enjaz / Tasheer form typing'),
    (26, 'PASS',   'Passport Data Update on QID (MOI)',                    'تحديث بيانات الجواز في الإقامة',             0,    35,  0, 3,  'Link renewed passport number to existing QID'),

    (27, 'PRO',    'Commercial Registration (CR) Renewal',                 'تجديد السجل التجاري',                        500,  100, 0, 10, 'MOCI Single Window CR annual renewal typing'),
    (28, 'PRO',    'New Company Formation (W.L.L. / Sole)',                'تأسيس شركة جديدة (سجل تجاري)',               1500, 350, 0, 35, 'Trade name, AoA typing & MOCI company registration'),
    (29, 'PRO',    'Commercial License (Baladiya) Renewal',                'تجديد الرخصة التجارية',                      1000, 120, 0, 12, 'Municipality trade license renewal & inspection form'),
    (30, 'PRO',    'Establishment Card (Computer Card) Renewal',           'تجديد قيد المنشأة (بطاقة الكمبيوتر)',        200,  75,  0, 8,  'MOI Establishment / Computer Card new or renewal'),
    (31, 'PRO',    'Qatar Chamber (QCCI) Membership Renewal',              'تجديد اشتراك غرفة قطر',                      500,  75,  0, 8,  'QCCI annual chamber certificate renewal'),
    (32, 'PRO',    'Dhareeba Tax Card / Nil Return Filing',                'البطاقة الضريبية / إقرار ضريبة',             0,    150, 0, 15, 'GTA Dhareeba tax registration & portal filing'),
    (33, 'PRO',    'CR Amendment / Partner Add or Activity Change',        'تعديل السجل التجاري (شركاء / أنشطة)',        500,  150, 0, 15, 'MOCI CR modification & AoA addendum typing'),
    (34, 'PRO',    'Trade Name Reservation',                               'حجز اسم تجاري',                              1000, 75,  0, 8,  'Commercial trade name reservation via MOCI'),

    (35, 'BANK',   'Corporate Bank Account Opening File (CBQ / QNB)',      'ملف فتح حساب بنكي للشركات',                  0,    250, 0, 25, 'Complete KYC, resolution & corporate account opening file'),
    (36, 'BANK',   'Monthly WPS Salary Sheet (SIF File Preparation)',      'إعداد ملف رواتب نظام حماية الأجور (WPS)',    0,    100, 0, 10, 'Qatar Central Bank SIF salary file preparation & upload'),
    (37, 'BANK',   'Bank Account Closure / IBAN Letter Typing',            'خطاب إغلاق حساب بنكي / شهادة آيبان',         0,    40,  0, 4,  'Official company request letter to Qatar banks'),
    (38, 'BANK',   'POS Machine / Merchant Account Application',           'طلب جهاز نقاط البيع البنكي',                 0,    120, 0, 12, 'Bank merchant acquiring & POS terminal form typing'),

    (39, 'HR',     'Ministry of Labour Employment Contract (Digital)',     'توثيق عقد عمل وزارة العمل',                  60,   60,  0, 6,  'MOL bilingual employment contract typing & authentication'),
    (40, 'HR',     'Visa Quota Approval Application (Labour)',             'طلب موافقة عمالة (كوتا)',                    0,    120, 0, 12, 'Ministry of Labour recruitment quota request'),
    (41, 'HR',     'Job Offer Letter / Appointment Letter Typing',         'طباعة خطاب عرض عمل',                         0,    35,  0, 3,  'Official company job offer letter drafting'),
    (42, 'HR',     'Salary Certificate / Experience Certificate',          'شهادة راتب / شهادة خبرة',                    0,    30,  0, 3,  'Bilingual salary or experience certificate for bank/embassy'),
    (43, 'HR',     'NOC / Release Letter Typing',                          'خطاب عدم ممانعة (NOC)',                      0,    35,  0, 3,  'No Objection Certificate drafting in Arabic & English'),
    (44, 'HR',     'Labour Complaint / Contract Cancellation Typing',      'إلغاء عقد عمل / شكوى عمالية',                0,    50,  0, 5,  'MOL contract termination or dispute application'),

    (45, 'TYPE',   'Arabic / English Document Typing (Per Page)',          'طباعة مستند عربي أو إنجليزي (للصفحة)',       0,    15,  0, 2,  'Standard official letter or document typing per page'),
    (46, 'TYPE',   'CV / Professional Resume Typing & Formatting',         'إعداد وتنسيق السيرة الذاتية (CV)',           0,    40,  0, 4,  'Modern ATS-ready resume drafting & PDF export'),
    (47, 'TYPE',   'Power of Attorney / Agreement Drafting',               'صياغة توكيل رسمي أو اتفاقية',                0,    80,  0, 8,  'MOJ notary Power of Attorney / partnership agreement draft'),
    (48, 'TYPE',   'Certified Legal Translation (Per Page)',               'ترجمة قانونية معتمدة (للصفحة)',              0,    50,  0, 5,  'Arabic <-> English certified document translation'),
    (49, 'TYPE',   'Color Printing / Scanning / Lamination / Binding',     'طباعة ملونة / مسح ضوئي / تغليف حراري',       0,    10,  0, 1,  'Document scanning, color printouts, and spiral binding'),
    (50, 'TYPE',   'Online Form Fill & Email / Portal Submission',         'تعبئة استمارة إلكترونية وإرسال مستندات',     0,    25,  0, 2,  'PDF merge, compress, online upload, and official email dispatch'),

    (51, 'DESIGN', 'Company Rubber Stamp Design & Order',                  'تصميم وطلب ختم شركة رسمي',                   0,    80,  0, 8,  'Self-inking round or rectangular company stamp'),
    (52, 'DESIGN', 'Business Card / Letterhead Design',                    'تصميم بطاقة عمل وورق رسمي',                  0,    75,  0, 8,  'Bilingual corporate visiting card & letterhead layout'),
    (53, 'DESIGN', 'Company Profile / Quotation Design',                   'تصميم ملف تعريف الشركة وعرض السعر',          0,    200, 0, 20, 'Corporate profile PDF & business proposal formatting'),
    (54, 'DESIGN', 'Logo Design & Brand Identity',                         'تصميم شعار وهوية تجارية',                    0,    250, 0, 25, 'Custom vector business logo in PNG/PDF/SVG')
)
INSERT INTO public.services (
  category_id,
  name_en,
  name_ar,
  government_fee,
  service_charge,
  additional_charge,
  staff_commission,
  description,
  is_custom_one_time,
  is_active,
  created_at
)
SELECT
  sc.id,
  ss.name_en,
  ss.name_ar,
  ss.gov_fee,
  ss.svc_charge,
  ss.addl_charge,
  ss.commission,
  ss.description,
  FALSE,
  TRUE,
  NOW() + (ss.serial_no * INTERVAL '1 second')
FROM seed_services ss
JOIN public.service_categories sc ON UPPER(sc.code) = ss.cat_code
WHERE NOT EXISTS (
  SELECT 1
  FROM public.services existing
  WHERE LOWER(existing.name_en) = LOWER(ss.name_en)
)
ORDER BY ss.serial_no ASC;

