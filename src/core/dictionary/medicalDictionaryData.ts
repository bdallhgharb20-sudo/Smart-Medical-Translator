import { DictionaryTerm, MedicalDomain } from '../../types';
import { EXPANDED_MEDICAL_TERMS } from './expandedMedicalDictionary';

const BASE_MEDICAL_DICTIONARY: DictionaryTerm[] = [
  // 1. علم الأجنة (Embryology)
  {
    id: 'emb-001',
    english: 'Fertilization',
    arabic: 'الإخصاب',
    definition: 'عملية اندماج الحيوان المنوي مع البويضة الناضجة لتكوين اللاقحة (الزيجوت) وبدء التطور الجنيني.',
    domain: 'علم الأجنة',
    synonyms: ['Syngamy', 'Conception'],
    examples: ['Fertilization usually takes place in the ampulla of the uterine tube.'],
    source: 'Langman\'s Medical Embryology'
  },
  {
    id: 'emb-002',
    english: 'Zygote',
    arabic: 'اللاقحة / الزيجوت',
    definition: 'الخلية ثنائية الصيغة الصبغية (2n) الناتجة عن اتحاد نواتي الجاميت الذكري والأنثوي.',
    domain: 'علم الأجنة',
    examples: ['The zygote undergoes rapid mitotic cleavages while travelling toward the uterus.'],
    source: 'Langman\'s Medical Embryology'
  },
  {
    id: 'emb-003',
    english: 'Blastocyst',
    arabic: 'الكيسة الأريمية',
    definition: 'مرحلة جنينية مبكرة تتكون من كتلة خلايا داخلية (الأرومة المضغية) وطبقة خلايا خارجية (الأرومة الغاذية) مع جوف مركزي.',
    domain: 'علم الأجنة',
    abbreviations: ['Blast.'],
    examples: ['The blastocyst implants into the endometrium around day 6 after fertilization.'],
    source: 'Langman\'s Medical Embryology'
  },
  {
    id: 'emb-004',
    english: 'Gastrulation',
    arabic: 'التخلق المعوي / تكوّن المعيدة',
    definition: 'العملية التطورية التي يتحول فيها القرص الجنيني ثنائي الطبقات إلى قرص ثلاثي الطبقات يضم الوريقات الجنينية الثلاث.',
    domain: 'علم الأجنة',
    examples: ['Gastrulation establishes the ectoderm, mesoderm, and endoderm germ layers.'],
    source: 'Langman\'s Medical Embryology'
  },
  {
    id: 'emb-005',
    english: 'Neurulation',
    arabic: 'التكوّن العصبي / التعصّب',
    definition: 'تشكّل الصفيحة العصبية وانغلاق الأنبوب العصبي الذي سيعطي الدماغ والحبل الشوكي لاحقاً.',
    domain: 'علم الأجنة',
    examples: ['Failure of complete neurulation results in neural tube defects such as spina bifida.'],
    source: 'Langman\'s Medical Embryology'
  },
  {
    id: 'emb-006',
    english: 'Teratogen',
    arabic: 'ماسخ جنيني / عامل مسبب للتشوهات',
    definition: 'أي عامل كيميائي أو فيزيائي أو بيولوجي يؤدي إلى تشوهات خلقية أثناء نمو الجنين.',
    domain: 'علم الأجنة',
    examples: ['Thalidomide and isotretinoin are potent human teratogens.'],
    source: 'Moore Clinically Oriented Embryology'
  },

  // 2. التشريح (Anatomy)
  {
    id: 'ana-001',
    english: 'Myocardium',
    arabic: 'عضلة القلب',
    definition: 'الطبقة العضلية الوسطى السميكة من جدار القلب المسؤولة عن الضخ والانقباض.',
    domain: 'التشريح',
    synonyms: ['Cardiac muscle'],
    examples: ['Myocardial ischemia occurs when blood flow to the heart muscle is obstructed.'],
    source: 'Gray\'s Anatomy'
  },
  {
    id: 'ana-002',
    english: 'Aorta',
    arabic: 'الشريان الأبهر / الأورطي',
    definition: 'أكبر شريان في جسم الإنسان ينشأ من البطين الأيسر وينقل الدم المؤكسج إلى أنحاء الجسم.',
    domain: 'التشريح',
    abbreviations: ['Ao'],
    examples: ['The aorta branches into the brachiocephalic, left common carotid, and subclavian arteries.'],
    source: 'Gray\'s Anatomy'
  },
  {
    id: 'ana-003',
    english: 'Diaphragm',
    arabic: 'الحجاب الحاجز',
    definition: 'عضلة رئيسية مقببة تفصل التجويف الصدري عن التجويف البطني وتلعب دوراً أساسياً في عملية التنفس.',
    domain: 'التشريح',
    examples: ['Contraction of the diaphragm increases thoracic cavity volume during inhalation.'],
    source: 'Gray\'s Anatomy'
  },
  {
    id: 'ana-004',
    english: 'Brachial Plexus',
    arabic: 'الضفيرة العضدية',
    definition: 'شبكة عصبية معقدة تنشأ من الجذور الرقبية (C5-T1) وتغذي الكتف والطرف العلوي حركياً وحسياً.',
    domain: 'التشريح',
    abbreviations: ['BP'],
    examples: ['Injury to the upper trunk of the brachial plexus produces Erb-Duchenne palsy.'],
    source: 'Gray\'s Anatomy'
  },
  {
    id: 'ana-005',
    english: 'Peritoneum',
    arabic: 'الغشاء البريتوني / الصفاق',
    definition: 'غشاء مصلي رقيق يبطن جدار التجويف البطني ويغلف الأحشاء الداخلية.',
    domain: 'التشريح',
    examples: ['The peritoneal cavity normally contains a small volume of lubricating serous fluid.'],
    source: 'Gray\'s Anatomy'
  },

  // 3. علم وظائف الأعضاء (Physiology)
  {
    id: 'phy-001',
    english: 'Action Potential',
    arabic: 'جهد الفعل',
    definition: 'تغير كهروكيميائي سريع وعابر في استقطاب غشاء الخلية العصبية أو العضلية ينتقل على طول الغشاء.',
    domain: 'علم وظائف الأعضاء',
    abbreviations: ['AP'],
    examples: ['Depolarization opens voltage-gated sodium channels, initiating an action potential.'],
    source: 'Guyton and Hall Medical Physiology'
  },
  {
    id: 'phy-002',
    english: 'Homeostasis',
    arabic: 'الاستتباب / الاتزان البدني',
    definition: 'قدرة الجسم الفسيولوجية على الحفاظ على بيئة داخلية ثابتة ومستقرة رغم التغيرات الخارجية.',
    domain: 'علم وظائف الأعضاء',
    examples: ['Negative feedback loops are crucial for maintaining glucose homeostasis.'],
    source: 'Guyton and Hall Medical Physiology'
  },
  {
    id: 'phy-003',
    english: 'Glomerular Filtration Rate',
    arabic: 'معدل الترشيح الكبيبي',
    definition: 'حجم السائل المترشح من كبيبات الكلى في الدقيقة الواحدة، ويعد مؤشراً حيوياً لوظائف الكلى.',
    domain: 'علم وظائف الأعضاء',
    abbreviations: ['GFR', 'eGFR'],
    examples: ['A decline in GFR is a hallmark of progressing chronic kidney disease.'],
    source: 'Guyton and Hall Medical Physiology'
  },
  {
    id: 'phy-004',
    english: 'Cardiac Output',
    arabic: 'النتاج القلبي',
    definition: 'حجم الدم الذي يضخه كل بطين في الدقيقة الواحدة (الضربة × ضربات القلب).',
    domain: 'علم وظائف الأعضاء',
    abbreviations: ['CO'],
    examples: ['Normal resting cardiac output in an adult is approximately 5 L/min.'],
    source: 'Guyton and Hall Medical Physiology'
  },
  {
    id: 'phy-005',
    english: 'Refractory Period',
    arabic: 'فترة الجموح',
    definition: 'الفترة الزمنية التي تعقب استثارة الخلية العصبية أو العضلية ولا يمكن خلالها توليد جهد فعل جديد.',
    domain: 'علم وظائف الأعضاء',
    examples: ['The absolute refractory period prevents tetanic contractions in cardiac myocytes.'],
    source: 'Guyton and Hall Medical Physiology'
  },

  // 4. علم الأنسجة (Histology)
  {
    id: 'his-001',
    english: 'Stratified Squamous Epithelium',
    arabic: 'النسيج الطلائي الحرشفي المطبق',
    definition: 'نسيج طلائي يتكون من طبقات متعددة من الخلايا، سطحه حرشفي ويوفر حماية ميكانيكية ضد الاحتكاك.',
    domain: 'علم الأنسجة',
    examples: ['The epidermis of skin consists of keratinized stratified squamous epithelium.'],
    source: 'Junqueira\'s Basic Histology'
  },
  {
    id: 'his-002',
    english: 'Macrophage',
    arabic: 'الخلية البلعمية الكبيرة',
    definition: 'خلية مناعية متمايزة من الوحيدات تستقر في الأنسجة وتلتهم الحطام الخلوي ومسببات الأمراض.',
    domain: 'علم الأنسجة',
    synonyms: ['Histiocyte'],
    examples: ['Kupffer cells are specialized macrophages residing in hepatic sinusoids.'],
    source: 'Junqueira\'s Basic Histology'
  },
  {
    id: 'his-003',
    english: 'Fibroblast',
    arabic: 'الأرومة الليفية',
    definition: 'الخلية الأكثر شيوعاً في النسيج الضام، مسؤولة عن تصنيع ألياف الكولاجين والمطاط والمادة الخلالية.',
    domain: 'علم الأنسجة',
    examples: ['Fibroblasts proliferate actively at the site of tissue injury to deposit scar collagen.'],
    source: 'Junqueira\'s Basic Histology'
  },
  {
    id: 'his-004',
    english: 'Intercalated Disc',
    arabic: 'القرص البيني',
    definition: 'روابط ميكانيكية وكهربائية معقدة (تحتوي على موصلات فجوية وديسموسومات) تربط خلايا عضلة القلب المتجاورة.',
    domain: 'علم الأنسجة',
    examples: ['Intercalated discs permit rapid electrical propagation across the cardiac syncytium.'],
    source: 'Junqueira\'s Basic Histology'
  },

  // 5. علم الأمراض (Pathology)
  {
    id: 'pat-001',
    english: 'Necrosis',
    arabic: 'النخر / الموت النسيجي الخلوي',
    definition: 'موت مرضي غير مبرمج للخلايا ناتج عن إصابة شديدة مصحوب بانتفاخ الخلية وتمزق غشائها وحدوث التهاب.',
    domain: 'علم الأمراض',
    examples: ['Coagulative necrosis is typical of hypoxic cell death in myocardial infarction.'],
    source: 'Robbins Basic Pathology'
  },
  {
    id: 'pat-002',
    english: 'Apoptosis',
    arabic: 'الموت الخلوي المبرمج',
    definition: 'عملية موت خلوي منظمة وذاتية خاضعة لرقابة جينية ودون إثارة استجابة التهابية محيطة.',
    domain: 'علم الأمراض',
    synonyms: ['Programmed cell death'],
    examples: ['Apoptosis eliminates autoreactive lymphocytes during immune selection.'],
    source: 'Robbins Basic Pathology'
  },
  {
    id: 'pat-003',
    english: 'Hypertrophy',
    arabic: 'تضخم الأنسجة',
    definition: 'زيادة في حجم الخلايا يؤدي إلى تضخم العضو دون زيادة في عدد الخلايا، غالباً كرد فعل لزيادة العبء الوظيفي.',
    domain: 'علم الأمراض',
    examples: ['Left ventricular hypertrophy develops secondary to persistent systemic hypertension.'],
    source: 'Robbins Basic Pathology'
  },
  {
    id: 'pat-004',
    english: 'Atherosclerosis',
    arabic: 'تصلب الشرايين العصيدي',
    definition: 'مرض وعائي التهابي مزمن يتميز بتراكم اللويحات الدهنية في البطانة الشريانية مسبباً تضيق الوعاء وضعف مرونته.',
    domain: 'علم الأمراض',
    examples: ['Atherosclerosis is the leading cause of coronary artery disease and stroke worldwide.'],
    source: 'Robbins Basic Pathology'
  },

  // 6. الأحياء الدقيقة (Microbiology)
  {
    id: 'mic-001',
    english: 'Gram-Positive',
    arabic: 'موجبة صبغة جرام',
    definition: 'بكتيريا تتميز بجدار خلوي سميك يتكون من طبقات متعددة من الببتيدوجلايكان يحتفظ بصبغة الكريستال البنفسجية.',
    domain: 'الأحياء الدقيقة',
    examples: ['Staphylococcus aureus is a classic Gram-positive coccus arranged in clusters.'],
    source: 'Jawetz Medical Microbiology'
  },
  {
    id: 'mic-002',
    english: 'Bacteriophage',
    arabic: 'العاثية / لاقم البكتيريا',
    definition: 'فيروس يهاجم البكتيريا ويتكاثر بداخلها، ويستخدم في نقل الجينات ودراسات العلاج البديل للمضادات.',
    domain: 'الأحياء الدقيقة',
    abbreviations: ['Phage'],
    examples: ['Bacteriophages mediate horizontal gene transfer via transduction.'],
    source: 'Jawetz Medical Microbiology'
  },
  {
    id: 'mic-003',
    english: 'Endotoxin',
    arabic: 'السم الداخلي',
    definition: 'مركب عديد السكاريد الشحمي (LPS) موجود في الغشاء الخارجي للبكتيريا سالبة الجرام ويتحرر عند تحللها مثيراً الصدمة الإنتانية.',
    domain: 'الأحياء الدقيقة',
    synonyms: ['Lipopolysaccharide (LPS)'],
    examples: ['Endotoxin release triggers excessive production of TNF-alpha and IL-1 by macrophages.'],
    source: 'Jawetz Medical Microbiology'
  },

  // 7. الكيمياء الحيوية (Biochemistry)
  {
    id: 'bio-001',
    english: 'Glycolysis',
    arabic: 'تحلل الجلوكوز / مسار تحلل السكر',
    definition: 'مسار أيضي لاهوائي في السيتوسول يتم فيه تكسير جزيء الجلوكوز إلى جزيئين من البيروفات مع إنتاج ATP وNADH.',
    domain: 'الكيمياء الحيوية',
    examples: ['Phosphofructokinase-1 catalyzes the key rate-limiting step of glycolysis.'],
    source: 'Harper\'s Illustrated Biochemistry'
  },
  {
    id: 'bio-002',
    english: 'Oxidative Phosphorylation',
    arabic: 'الفسفرة التأكسدية',
    definition: 'العملية الأيضية في الغشاء الداخلي للميتوكوندريا التي تصنع معظم ATP عبر سلسلة نقل الإلكترون وقوة البروتون المحركة.',
    domain: 'الكيمياء الحيوية',
    abbreviations: ['OxPhos'],
    examples: ['ATP synthase harnesses the electrochemical proton gradient generated by OxPhos.'],
    source: 'Harper\'s Illustrated Biochemistry'
  },
  {
    id: 'bio-003',
    english: 'Hemoglobin A1c',
    arabic: 'الهيموجلوبين السكري (التراكمي)',
    definition: 'هيموجلوبين يرتبط بالجلوكوز لا إنزيمياً، ويعكس متوسط تركيز سكر الدم خلال آخر شهرين إلى ثلاثة أشهر.',
    domain: 'الكيمياء الحيوية',
    abbreviations: ['HbA1c'],
    examples: ['An HbA1c value of 6.5% or greater is diagnostic for diabetes mellitus.'],
    source: 'Tietz Textbook of Clinical Chemistry'
  },

  // 8. أمراض الدم (Hematology)
  {
    id: 'hem-001',
    english: 'Erythrocyte',
    arabic: 'كرية الدم الحمراء',
    definition: 'خلية دم مقعرة الوجهين عديمة النواة تحتوي على الهيموجلوبين ومهمتها نقل الأكسجين وثاني أكسيد الكربون.',
    domain: 'أمراض الدم',
    synonyms: ['Red blood cell (RBC)'],
    abbreviations: ['RBC'],
    examples: ['The average lifespan of a circulating mature erythrocyte is approximately 120 days.'],
    source: 'Hoffman Hematology'
  },
  {
    id: 'hem-002',
    english: 'Thrombocytopenia',
    arabic: 'قلة الصفائح الدموية',
    definition: 'انخفاض عدد الصفائح الدموية في الدورة الدموية إلى أقل من 150,000 لكل ميكرولتر، مما يزيد خطر النزف.',
    domain: 'أمراض الدم',
    examples: ['Drug-induced thrombocytopenia should be evaluated in patients with unexplained petechiae.'],
    source: 'Hoffman Hematology'
  },
  {
    id: 'hem-003',
    english: 'Leukemia',
    arabic: 'ابيضاض الدم / سرطان الدم',
    definition: 'ورم خبيث يصيب الخلايا المكونة للدم في نخاع العظم ويتميز بتكاثر غير منضبط للكريات البيضاء غير الناضجة.',
    domain: 'أمراض الدم',
    examples: ['Acute myeloid leukemia (AML) presents with bone marrow failure and fatigue.'],
    source: 'Hoffman Hematology'
  },

  // 9. علم المناعة (Immunology)
  {
    id: 'imm-001',
    english: 'Antibody',
    arabic: 'الجسم المضاد / الغلوبولين المناعي',
    definition: 'بروتين سكري تفرزه الخلايا البلازمية يرتبط تحديداً بمستضد غريب لإبطال مفعوله أو تسهيل القضاء عليه.',
    domain: 'علم المناعة',
    synonyms: ['Immunoglobulin (Ig)'],
    abbreviations: ['Ab', 'Ig'],
    examples: ['IgG is the most abundant immunoglobulin in serum and crosses the placental barrier.'],
    source: 'Abbas Cellular and Molecular Immunology'
  },
  {
    id: 'imm-002',
    english: 'Cytokine',
    arabic: 'السيتوكين',
    definition: 'جزيئات إشارية بروتينية صغيرة تفرزها خلايا الجهاز المناعي لتنظيم الالتهاب والاستجابة المناعية وتمايز الخلايا.',
    domain: 'علم المناعة',
    examples: ['A cytokine storm can lead to systemic multi-organ dysfunction and vascular collapse.'],
    source: 'Abbas Cellular and Molecular Immunology'
  },
  {
    id: 'imm-003',
    english: 'Major Histocompatibility Complex',
    arabic: 'معقد التوافق النسيجي الكبير',
    definition: 'مجموعة من البروتينات السطحية المشفرة جينياً تعرض شظايا الببتيدات لمستقبلات الخلايا التائية (T cells).',
    domain: 'علم المناعة',
    abbreviations: ['MHC', 'HLA'],
    examples: ['MHC class I presents endogenous viral peptides to CD8+ cytotoxic T lymphocytes.'],
    source: 'Abbas Cellular and Molecular Immunology'
  },

  // 10. الطفيليات (Parasitology)
  {
    id: 'par-001',
    english: 'Plasmodium falciparum',
    arabic: 'المتصورة المنجلية',
    definition: 'طفيلي أولي ينقله بعوض الأنوفيلس ويعد العامل المسبب لأشد أنواع الملاريا فتكاً وخطورة عند الإنسان.',
    domain: 'الطفيليات',
    examples: ['Plasmodium falciparum sequestration in cerebral microvessels leads to cerebral malaria.'],
    source: 'Markell and Voge\'s Medical Parasitology'
  },
  {
    id: 'par-002',
    english: 'Schistosoma mansoni',
    arabic: 'المنشقة المنسونية / بلهارسيا المستقيم',
    definition: 'دودة مسطحة طفيلية تصيب الأوردة المساريقية للإنسان وتسبب البلهارسيا المعوية وتليف الكبد.',
    domain: 'الطفيليات',
    examples: ['Cercariae penetrate intact skin upon exposure to contaminated freshwater.'],
    source: 'Markell and Voge\'s Medical Parasitology'
  },

  // 11. المختبرات الطبية (Clinical Labs)
  {
    id: 'lab-001',
    english: 'Complete Blood Count',
    arabic: 'تحليل صورة الدم الكاملة',
    definition: 'فحص مخبري شامل يقيس عدد وشكل كريات الدم الحمراء، البيضاء، الصفائح، والهيموجلوبين ومؤشرات الكريات.',
    domain: 'المختبرات الطبية',
    abbreviations: ['CBC'],
    examples: ['The CBC showed an elevated leukocyte count with a left shift indicating acute bacterial infection.'],
    source: 'Henry\'s Clinical Diagnosis'
  },
  {
    id: 'lab-002',
    english: 'Polymerase Chain Reaction',
    arabic: 'تفاعل البوليميراز المتسلسل',
    definition: 'تقنية مخبرية جزيئية لتضخيم وإنتاج ملايين النسخ من تسلسل محدد من الحمض النووي (DNA) بدقة عالية.',
    domain: 'المختبرات الطبية',
    abbreviations: ['PCR', 'RT-PCR'],
    examples: ['Real-time PCR provides sensitive and quantitative detection of viral load.'],
    source: 'Henry\'s Clinical Diagnosis'
  },

  // 12. الأدوية (Pharmacology)
  {
    id: 'pha-001',
    english: 'Bioavailability',
    arabic: 'التوافر الحيوي',
    definition: 'نسبة الدواء ومعدل وصوله إلى الدورة الدموية الجهازية دون تغير كيميائي مقارنة بالجرعة المعطاة.',
    domain: 'الأدوية',
    abbreviations: ['F'],
    examples: ['Intravenous drug administration exhibits 100% bioavailability by definition.'],
    source: 'Katzung Basic and Clinical Pharmacology'
  },
  {
    id: 'pha-002',
    english: 'Agonist',
    arabic: 'ناهض / محفز المستقبل',
    definition: 'دواء أو مادة ترتبط بمستقبل خلوي وتحفزه لإحداث استجابة حيوية مشابهة للمادة الطبيعية.',
    domain: 'الأدوية',
    examples: ['Salbutamol is a selective beta-2 adrenergic receptor agonist used as a bronchodilator.'],
    source: 'Katzung Basic and Clinical Pharmacology'
  },
  {
    id: 'pha-003',
    english: 'Therapeutic Index',
    arabic: 'المؤشر العلاجي',
    definition: 'النسبة بين الجرعة السامة والجرعة الفعالة علاجياً (TD50 / ED50)، وتدل على مدى أمان الدواء.',
    domain: 'الأدوية',
    abbreviations: ['TI'],
    examples: ['Warfarin and digoxin have narrow therapeutic indices requiring strict therapeutic drug monitoring.'],
    source: 'Katzung Basic and Clinical Pharmacology'
  },

  // 13. التمريض (Nursing)
  {
    id: 'nur-001',
    english: 'Vital Signs',
    arabic: 'العلامات الحيوية',
    definition: 'القياسات الفسيولوجية الأساسية التي تشمل درجة الحرارة، النبض، معدل التنفس، وضغط الدم وأكسجة الدم.',
    domain: 'التمريض',
    abbreviations: ['VS'],
    examples: ['The triage nurse documented the patient\'s vital signs immediately upon arrival in the emergency ward.'],
    source: 'Potter & Perry Fundamentals of Nursing'
  },
  {
    id: 'nur-002',
    english: 'Aseptic Technique',
    arabic: 'الأسلوب التعقيمي / تقنية التطهير التام',
    definition: 'مجموعة من الإجراءات الوقائية الهادفة لمنع انتقال الكائنات الحية الدقيقة إلى الجروح أو الأدوات الطبية.',
    domain: 'التمريض',
    examples: ['Strict aseptic technique must be maintained during urinary catheter insertion.'],
    source: 'Potter & Perry Fundamentals of Nursing'
  },

  // 14. طب الأسنان (Dentistry)
  {
    id: 'den-001',
    english: 'Enamel',
    arabic: 'مينا الأسنان',
    definition: 'الطبقة الخارجية البيضاء الصلبة الشديدة التمعدن التي تغطي تاج السن وتعد أقسى نسيج في جسم الإنسان.',
    domain: 'طب الأسنان',
    examples: ['Acid erosion causes demineralization of dental enamel.'],
    source: 'Ten Cate\'s Oral Histology'
  },
  {
    id: 'den-002',
    english: 'Periodontium',
    arabic: 'النسيج الداعم للسن / حواشي السن',
    definition: 'الأنسجة المتخصصة التي تحيط بالسن وتثبته في عظم الفك، وتشمل اللثة، الملاط، الرباط اللثوي والعظم السنخي.',
    domain: 'طب الأسنان',
    examples: ['Chronic untreated periodontitis causes irreversible destruction of the periodontium and tooth loss.'],
    source: 'Carranza\'s Clinical Periodontology'
  },

  // 15. الصحة العامة (Public Health)
  {
    id: 'pub-001',
    english: 'Epidemiology',
    arabic: 'علم الأوبئة / الوبائيات',
    definition: 'دراسة توزيع وتواتر ومحددات الحالات أو الأحداث المتعلقة بالصحة في مجموعات سكانية معينة.',
    domain: 'الصحة العامة',
    examples: ['Epidemiological surveillance is essential for early outbreak detection and vaccination planning.'],
    source: 'Gordis Epidemiology'
  },
  {
    id: 'pub-002',
    english: 'Herd Immunity',
    arabic: 'مناعة القطيع / المناعة المجتمعية',
    definition: 'حماية غير مباشرة للمجتمع ضد مرض معدٍ تتحقق عندما يكتسب جزء كبير كافٍ من السكان مناعة ضده.',
    domain: 'الصحة العامة',
    examples: ['Achieving high vaccination coverage induces herd immunity to protect unimmunized neonates.'],
    source: 'Gordis Epidemiology'
  },

  // 16. الباطنة والطب السريري (Internal Medicine)
  {
    id: 'int-001',
    english: 'Myocardial Infarction',
    arabic: 'احتشاء عضلة القلب / الجلطة القلبية',
    definition: 'نقص حاد ومفاجئ في التروية الدموية لعضلة القلب يؤدي لنخر وتلف خلايا العضلة، يتميز بألم صدري ضاغط وارتفاع إنزيمات التروبونين.',
    domain: 'الباطنة والطب السريري',
    abbreviations: ['MI', 'STEMI', 'NSTEMI'],
    synonyms: ['Heart Attack', 'Coronary Thrombosis'],
    examples: ['Immediate reperfusion therapy is critical in acute ST-elevation myocardial infarction.'],
    source: 'Harrison\'s Principles of Internal Medicine'
  },
  {
    id: 'int-002',
    english: 'Diabetic Ketoacidosis',
    arabic: 'الحماض الكيتوني السكري',
    definition: 'مضاعفة استقلابية حادة وخطيرة لمرض السكري ناتجة عن نقص حاد في الإنسولين، تتسم بفرط سكر الدم، فرط الكيتونات، وحماض استقلابي.',
    domain: 'الباطنة والطب السريري',
    abbreviations: ['DKA'],
    examples: ['Management of DKA requires vigorous fluid resuscitation, potassium replacement, and continuous IV insulin.'],
    source: 'Harrison\'s Principles of Internal Medicine'
  },

  // 17. الجراحة العامة (General Surgery)
  {
    id: 'surg-001',
    english: 'Appendectomy',
    arabic: 'استئصال الزائدة الدودية',
    definition: 'عملية جراحية تجرى لاستئصال الزائدة الدودية الملتهبة إما عبر المنظار (Laparoscopic) أو الجراحة المفتوحة لتفادي انثقابها.',
    domain: 'الجراحة العامة',
    abbreviations: ['Appy'],
    examples: ['Laparoscopic appendectomy offers faster postoperative recovery and lower surgical site infection rates.'],
    source: 'Schwartz\'s Principles of Surgery'
  },
  {
    id: 'surg-002',
    english: 'Cholecystitis',
    arabic: 'التهاب المرارة',
    definition: 'التهاب حاد أو مزمن في جدار المرارة ينجم في أغلب الحالات عن انسداد القناة المرارية بحصاة صفراوية.',
    domain: 'الجراحة العامة',
    examples: ['Acute cholecystitis typically presents with right upper quadrant pain, fever, and a positive Murphy sign.'],
    source: 'Schwartz\'s Principles of Surgery'
  },

  // 18. طب الأطفال (Pediatrics)
  {
    id: 'ped-001',
    english: 'Bronchiolitis',
    arabic: 'التهاب القصيبات الهوائية',
    definition: 'عدوى فيروسية شائعة تصيب المسالك التنفسية السفلية لدى الرضع دون عمر السنتين، وغالباً ما تنجم عن الفيروس المخلوي التنفسي (RSV).',
    domain: 'طب الأطفال',
    abbreviations: ['RSV'],
    examples: ['Bronchiolitis manifests with tachypnea, wheezing, and chest retractions in infants.'],
    source: 'Nelson Textbook of Pediatrics'
  },
  {
    id: 'ped-002',
    english: 'Apgar Score',
    arabic: 'حرز أبغار / مقياس أبغار للوليد',
    definition: 'نظام تقييم سريري سريع للحالة الفيزيولوجية للمولود الجديد يُجرى في الدقيقتين الأولى والخامسة بعد الولادة.',
    domain: 'طب الأطفال',
    examples: ['The Apgar score evaluates heart rate, respiratory effort, muscle tone, reflex irritability, and skin color.'],
    source: 'Nelson Textbook of Pediatrics'
  },

  // 19. النساء والتوليد (Obstetrics & Gynecology)
  {
    id: 'obg-001',
    english: 'Pre-eclampsia',
    arabic: 'مقدمات الارتعاج / تسمم الحمل',
    definition: 'متلازمة متعددة الأجهزة تحدث بعد الأسبوع العشرين من الحمل وتتميز بارتفاع ضغط الدم مع وجود بروتين في البول أو خلل بوظائف الأعضاء.',
    domain: 'النساء والتوليد',
    abbreviations: ['PE'],
    examples: ['Magnesium sulfate is the anticonvulsant of choice to prevent eclamptic seizures in severe pre-eclampsia.'],
    source: 'Williams Obstetrics'
  },
  {
    id: 'obg-002',
    english: 'Placenta Previa',
    arabic: 'المشيمة المنزاحة',
    definition: 'انغراس المشيمة في الجزء السفلي من الرحم فوق عنق الرحم أو بالقرب منه، مما يسبب نزيفاً مهبلياً غير مؤلم في الثلث الأخير من الحمل.',
    domain: 'النساء والتوليد',
    examples: ['Painless vaginal bleeding in the third trimester raises strong clinical suspicion of placenta previa.'],
    source: 'Williams Obstetrics'
  },

  // 20. طب الطوارئ والعناية المركزة (Emergency & ICU)
  {
    id: 'em-001',
    english: 'Triage',
    arabic: 'الفرز الطبي السريري',
    definition: 'عملية تصنيف وتحديد أولويات علاج المرضى في أقسام الطوارئ والكوارث بحسب خطورة حالتهم السريرية واحتمالية النجاة.',
    domain: 'طب الطوارئ والعناية المركزة',
    examples: ['Emergency department triage ensures immediate resuscitation for hemodynamically unstable patients.'],
    source: 'Tintinalli\'s Emergency Medicine'
  },
  {
    id: 'em-002',
    english: 'Anaphylaxis',
    arabic: 'الصدمة التأقية / الحساسية المفرطة الحادة',
    definition: 'تفاعل تحسسي جهازي حاد وشديد يهدد الحياة، يتميز بضيق التنفس، الوذمة الوعائية، وهبوط حاد في ضغط الدم.',
    domain: 'طب الطوارئ والعناية المركزة',
    examples: ['Intramuscular epinephrine in the anterolateral thigh is the first-line medication for anaphylaxis.'],
    source: 'Tintinalli\'s Emergency Medicine'
  },

  // 21. الأشعة والتصوير الطبي (Radiology & Imaging)
  {
    id: 'rad-001',
    english: 'Magnetic Resonance Imaging',
    arabic: 'التصوير بالرنين المغناطيسي',
    definition: 'تقنية تصوير طبي غير جراحية تستخدم حقولاً مغناطيسية قوية وموجات راديوية لإنتاج صور ثلاثية الأبعاد عالية الدقة للأنسجة الرخوة.',
    domain: 'الأشعة والتصوير الطبي',
    abbreviations: ['MRI'],
    examples: ['MRI provides superior soft-tissue contrast compared to computed tomography for intracranial lesions.'],
    source: 'Grainger & Allison\'s Diagnostic Radiology'
  },

  // 22. الأمراض الجلدية (Dermatology)
  {
    id: 'derm-001',
    english: 'Psoriasis',
    arabic: 'الصدفية',
    definition: 'مرض جلدي التهابي مناعي مزمن يتسم بظهور لويحات حمراء محددة الحواف مغطاة بقشور فضية بيضاء، غالباً على السطوح الباسطة كالمرفقين والركبتين.',
    domain: 'الأمراض الجلدية',
    examples: ['Plaque psoriasis is driven by the interleukin-23/interleukin-17 immune inflammatory pathway.'],
    source: 'Rook\'s Textbook of Dermatology'
  },

  // 23. طب وجراحة العيون (Ophthalmology)
  {
    id: 'oph-001',
    english: 'Cataract',
    arabic: 'الساد / إعتام عدسة العين (المياه البيضاء)',
    definition: 'عكارة أو ضبابية غير مؤلمة في عدسة العين الطبيعية تؤدي إلى تراجع تدريجي في حدة الإبصار وزغللة في الرؤية.',
    domain: 'طب وجراحة العيون',
    examples: ['Phacoemulsification with intraocular lens implantation is the definitive surgical treatment for cataract.'],
    source: 'Kanski\'s Clinical Ophthalmology'
  },

  // 24. العظام والكسور (Orthopedics)
  {
    id: 'orth-001',
    english: 'Osteoarthritis',
    arabic: 'الفصال العظمي / خشونة المفاصل',
    definition: 'مرض تنكسي مفصلي يتميز بتآكل وفقدان الغضروف المفصلي وتشكّل نوابت عظمية (Osteophytes)، ويسبب ألماً وتيبساً مع الحركة.',
    domain: 'العظام والكسور',
    abbreviations: ['OA'],
    examples: ['Weight loss and low-impact exercise reduce biomechanical loading in knee osteoarthritis.'],
    source: 'Apley & Solomon\'s System of Orthopaedics'
  },

  // 25. الطب النفسي والعلوم السلوكية (Psychiatry)
  {
    id: 'psy-001',
    english: 'Major Depressive Disorder',
    arabic: 'اضطراب الاكتئاب الجسيم',
    definition: 'اضطراب مزاجي يتميز بمزاج منخفض مستمر وفقدان الشغف والمتعة (Anhedonia) واضطرابات في النوم والشهية لمدة أسبوعين على الأقل.',
    domain: 'الطب النفسي والعلوم السلوكية',
    abbreviations: ['MDD'],
    examples: ['Selective serotonin reuptake inhibitors (SSRIs) and cognitive behavioral therapy are first-line treatments for MDD.'],
    source: 'Kaplan & Sadock\'s Comprehensive Textbook of Psychiatry'
  },

  // 26. الأنف والأذن والحنجرة (ENT)
  {
    id: 'ent-001',
    english: 'Otitis Media',
    arabic: 'التهاب الأذن الوسطى',
    definition: 'التهاب الغشاء المخاطي المبطن للأذن الوسطى، شائع جداً عند الأطفال، ويترافق مع ألم بالأذن وحمى وتراكم سائل وراء غشاء الطبل.',
    domain: 'الأنف والأذن والحنجرة',
    abbreviations: ['AOM', 'OME'],
    examples: ['Streptococcus pneumoniae and Haemophilus influenzae are leading bacterial causes of acute otitis media.'],
    source: 'Cummings Otolaryngology'
  }
];

export const INITIAL_MEDICAL_DICTIONARY: DictionaryTerm[] = [
  ...BASE_MEDICAL_DICTIONARY,
  ...EXPANDED_MEDICAL_TERMS
];

export const MEDICAL_DOMAINS: MedicalDomain[] = [
  'علم الأجنة',
  'التشريح',
  'علم وظائف الأعضاء',
  'علم الأنسجة',
  'علم الأمراض',
  'الأحياء الدقيقة',
  'الكيمياء الحيوية',
  'أمراض الدم',
  'علم المناعة',
  'الطفيليات',
  'المختبرات الطبية',
  'الأدوية',
  'التمريض',
  'طب الأسنان',
  'الصحة العامة',
  'الباطنة والطب السريري',
  'الجراحة العامة',
  'طب الأطفال',
  'النساء والتوليد',
  'طب الطوارئ والعناية المركزة',
  'الأشعة والتصوير الطبي',
  'الأمراض الجلدية',
  'طب وجراحة العيون',
  'العظام والكسور',
  'الطب النفسي والعلوم السلوكية',
  'الأنف والأذن والحنجرة'
];
