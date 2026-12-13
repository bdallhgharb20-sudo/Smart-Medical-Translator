import { DictionaryTerm } from '../../types';

export const EXPANDED_MEDICAL_TERMS: DictionaryTerm[] = [
  // --- التشريح (Anatomy) ---
  {
    id: 'ana-010',
    english: 'Heart',
    arabic: 'القلب',
    definition: 'عضو عضلي مجوف يقوم بضخ الدم عبر الجهاز الدوري إلى جميع أنسجة الجسم.',
    domain: 'التشريح',
    examples: ['The human heart has four chambers: two atria and two ventricles.']
  },
  {
    id: 'ana-011',
    english: 'Atrium',
    arabic: 'الأذين',
    definition: 'حجرة علوية في القلب تستقبل الدم العائد من الأوردة.',
    domain: 'التشريح',
    examples: ['The right atrium receives deoxygenated blood from the venae cavae.']
  },
  {
    id: 'ana-012',
    english: 'Ventricle',
    arabic: 'البطين',
    definition: 'حجرة سفلية عضلية في القلب تضخ الدم إلى الشرايين الرئيسية.',
    domain: 'التشريح',
    examples: ['The left ventricle pumps oxygenated blood into the systemic circulation via the aorta.']
  },
  {
    id: 'ana-013',
    english: 'Vena Cava',
    arabic: 'الوريد الأجوف',
    definition: 'الوريدان الرئيسيان (العلوي والسفلي) اللذان يحملان الدم غير المؤكسج إلى الأذين الأيمن.',
    domain: 'التشريح',
    abbreviations: ['SVC', 'IVC'],
    examples: ['The inferior vena cava drains blood from the lower limbs and abdomen.']
  },
  {
    id: 'ana-014',
    english: 'Coronary Artery',
    arabic: 'الشريان التاجي',
    definition: 'شرايين تتفرع من قاعدة الأبهر لتغذية عضلة القلب بالدم المؤكسج.',
    domain: 'التشريح',
    examples: ['Occlusion of a coronary artery leads to myocardial infarction.']
  },
  {
    id: 'ana-015',
    english: 'Lungs',
    arabic: 'الرئتان',
    definition: 'العضوان الرئيسيان في الجهاز التنفسي المسؤولان عن تبادل الغازات بين الهواء والدم.',
    domain: 'التشريح',
    examples: ['The right lung has three lobes, while the left lung has two lobes.']
  },
  {
    id: 'ana-016',
    english: 'Trachea',
    arabic: 'القصبة الهوائية / الرغامي',
    definition: 'أنبوب غضروفي يربط الحنجرة بالشعبتين الهوائيتين الرئيسيتين لنقل الهواء.',
    domain: 'التشريح',
    examples: ['The trachea bifurcates into the right and left main bronchi at the carina.']
  },
  {
    id: 'ana-017',
    english: 'Bronchus',
    arabic: 'الشعبة الهوائية / القصبة',
    definition: 'مجرى هوائي رئيسي يتفرع من الرغامي ويدخل إلى الرئة.',
    domain: 'التشريح',
    examples: ['The right main bronchus is wider, shorter, and more vertical than the left.']
  },
  {
    id: 'ana-018',
    english: 'Alveoli',
    arabic: 'الحويصلات الهوائية',
    definition: 'أكياس مجهرية رقيقة الجدران في نهاية الشجيرات الهوائية يحدث فيها تبادل الأكسجين وثاني أكسيد الكربون.',
    domain: 'التشريح',
    examples: ['Surfactant reduces surface tension within the alveoli to prevent collapse.']
  },
  {
    id: 'ana-019',
    english: 'Liver',
    arabic: 'الكبد',
    definition: 'أكبر غدة وعضو مصمت في البطن، مسؤول عن إزالة السموم، إنتاج الصفراء، وتصنيع البروتينات.',
    domain: 'التشريح',
    examples: ['The liver receives a dual blood supply from the portal vein and hepatic artery.']
  },
  {
    id: 'ana-020',
    english: 'Gallbladder',
    arabic: 'المرارة / الحويصلة الصفراوية',
    definition: 'عضو كيس الشكل يقع تحت الكبد يخزن ويركز العصارة الصفراوية.',
    domain: 'التشريح',
    examples: ['Cholecystokinin stimulates gallbladder contraction during digestion.']
  },
  {
    id: 'ana-021',
    english: 'Pancreas',
    arabic: 'البنكرياس / المعثكلة',
    definition: 'غدة مختلطة تفرز إنزيمات هاضمة في الاثني عشر وهرمونات (الأنسولين والجلوكاجون) في الدم.',
    domain: 'التشريح',
    examples: ['The islets of Langerhans in the pancreas contain insulin-secreting beta cells.']
  },
  {
    id: 'ana-022',
    english: 'Kidneys',
    arabic: 'الكليتان',
    definition: 'عضوان خلف البريتوان يقومان بفلترة الفضلات من الدم وتنظيم توازن السوائل والأملاح وإفراز البول.',
    domain: 'التشريح',
    examples: ['Each kidney contains approximately one million functional units called nephrons.']
  },
  {
    id: 'ana-023',
    english: 'Nephron',
    arabic: 'النفرون / الكليون',
    definition: 'الوحدة الوظيفية والتركيبية الدقيقة في الكلية المسؤولة عن ترشيح وإعادة امتصاص وإفراز البول.',
    domain: 'التشريح',
    examples: ['The nephron consists of a renal corpuscle and a renal tubule system.']
  },
  {
    id: 'ana-024',
    english: 'Brain',
    arabic: 'المخ / الدماغ',
    definition: 'العضو المركزي للجهاز العصبي المحمي داخل الجمجمة، ينسق الوظائف الحسية والحركية والمعرفية.',
    domain: 'التشريح',
    examples: ['The cerebral cortex is divided into frontal, parietal, temporal, and occipital lobes.']
  },
  {
    id: 'ana-025',
    english: 'Cerebellum',
    arabic: 'المخيخ',
    definition: 'بنية دماغية تقع في الحفرة القحفية الخلفية مسؤولة عن التوازن وتنسيق الحركات الدقيقة.',
    domain: 'التشريح',
    examples: ['Damage to the cerebellum causes ataxia, dysmetria, and intention tremor.']
  },
  {
    id: 'ana-026',
    english: 'Brainstem',
    arabic: 'جذع الدماغ',
    definition: 'جزء من الدماغ يربط المخ بالحبل الشوكي ويتكون من الدماغ المتوسط والجسر والبصلة السيسائية.',
    domain: 'التشريح',
    examples: ['The brainstem controls vital autonomic functions like cardiac rhythm and respiration.']
  },
  {
    id: 'ana-027',
    english: 'Spinal Cord',
    arabic: 'الحبل الشوكي / النخاع الشوكي',
    definition: 'حزمة أسطوانية من الألياف العصبية تمتد داخل القناة الفقرية وتنقل الإشارات بين الدماغ والجسم.',
    domain: 'التشريح',
    examples: ['The spinal cord gives rise to 31 pairs of spinal nerves.']
  },
  {
    id: 'ana-028',
    english: 'Spleen',
    arabic: 'الطحال',
    definition: 'أكبر عضو لمفاوي في الجسم يقوم بفلترة الدم وإزالة كريات الدم الحمراء الهرمة والمناعة.',
    domain: 'التشريح',
    examples: ['The red pulp of the spleen filters antigens and senescent erythrocytes from blood.']
  },
  {
    id: 'ana-029',
    english: 'Stomach',
    arabic: 'المعدة',
    definition: 'عضو عضلي يفرز حمض الهيدروكلوريك وإنزيم البيبسين لبدء الهضم الأولي للأغذية.',
    domain: 'التشريح',
    examples: ['Parietal cells in the stomach secrete hydrochloric acid and intrinsic factor.']
  },
  {
    id: 'ana-030',
    english: 'Small Intestine',
    arabic: 'الأمعاء الدقيقة',
    definition: 'الجزء الأطول من الجهاز الهضمي (الاثني عشر، الصائم، واللفائفي) المسؤول عن معظم الهضم والامتصاص.',
    domain: 'التشريح',
    examples: ['Villi and microvilli dramatically increase the absorptive surface area of the small intestine.']
  },
  {
    id: 'ana-031',
    english: 'Femur',
    arabic: 'عظم الفخذ',
    definition: 'أطول وأقوى عظم في جسم الإنسان يمتد من الحوض إلى مفصل الركبة.',
    domain: 'التشريح',
    examples: ['The head of the femur articulates with the acetabulum of the pelvis.']
  },

  // --- علم وظائف الأعضاء (Physiology) ---
  {
    id: 'phy-010',
    english: 'Homeostasis',
    arabic: 'الاستتباب / الاتزان البدني الداخلي',
    definition: 'قدرة الجسم الفسيولوجية على الحفاظ على بيئة داخلية ثابتة ومستقرة رغم التغيرات الخارجية.',
    domain: 'علم وظائف الأعضاء',
    examples: ['Negative feedback loops are essential mechanisms for maintaining physiological homeostasis.']
  },
  {
    id: 'phy-011',
    english: 'Action Potential',
    arabic: 'جهد الفعل',
    definition: 'تغير كهربائي سريع ومؤقت وموجي في غشاء الخلية العصبية أو العضلية لنقل النبضات.',
    domain: 'علم وظائف الأعضاء',
    examples: ['Voltage-gated sodium channels open rapidly to initiate the depolarization phase of the action potential.']
  },
  {
    id: 'phy-012',
    english: 'Cardiac Output',
    arabic: 'الناتج القلبي / نتاج القلب',
    definition: 'حجم الدم الذي يضخه البطين في الدقيقة الواحدة، ويساوي حاصل ضرب حجم الضربة في معدل نبضات القلب.',
    domain: 'علم وظائف الأعضاء',
    abbreviations: ['CO'],
    examples: ['Normal resting cardiac output in an adult human is approximately 5 liters per minute.']
  },
  {
    id: 'phy-013',
    english: 'Blood Pressure',
    arabic: 'ضغط الدم',
    definition: 'القوة التي يؤثر بها الدم المتدفق على جدران الأوعية الدموية الشريانية.',
    domain: 'علم وظائف الأعضاء',
    abbreviations: ['BP'],
    examples: ['Blood pressure is regulated by baroreceptors and the renin-angiotensin-aldosterone system.']
  },
  {
    id: 'phy-014',
    english: 'Depolarization',
    arabic: 'إزالة الاستقطاب',
    definition: 'انخفاض في فرق الجهد عبر غشاء الخلية، مما يجعل داخل الخلية أقل سلبية أو إيجابياً.',
    domain: 'علم وظائف الأعضاء',
    examples: ['Influx of Na+ ions causes depolarization of the myocardial cell membrane.']
  },
  {
    id: 'phy-015',
    english: 'Repolarization',
    arabic: 'إعادة الاستقطاب',
    definition: 'عودة جهد غشاء الخلية إلى حالة الراحة السلبية بعد حدوث جهد الفعل عبر خروج أيونات البوتاسيوم.',
    domain: 'علم وظائف الأعضاء',
    examples: ['Efflux of potassium ions mediates repolarization of the excitable membrane.']
  },
  {
    id: 'phy-016',
    english: 'Glomerular Filtration Rate',
    arabic: 'معدل الترشيح الكبيبي',
    definition: 'حجم السائل المترشح من الشعيرات الدموية الكبيبية الكلوية إلى محفظة بومان في الدقيقة.',
    domain: 'علم وظائف الأعضاء',
    abbreviations: ['GFR'],
    examples: ['GFR is a fundamental marker used in clinical practice to evaluate renal function.']
  },
  {
    id: 'phy-017',
    english: 'Hemostasis',
    arabic: 'الإرقاء / وقف النزف',
    definition: 'العملية الفسيولوجية التي توقف النزيف من الأوعية الدموية التالفة عبر تضيق الوعاء وسدادة الصفيحات والتخثر.',
    domain: 'علم وظائف الأعضاء',
    examples: ['Primary hemostasis involves platelet adhesion, activation, and aggregation at the injury site.']
  },
  {
    id: 'phy-018',
    english: 'Insulin',
    arabic: 'الأنسولين',
    definition: 'هرمون ببتيدي تفرزه خلايا بيتا في البنكرياس لخفض مستوى الجلوكوز في الدم عن طريق تعزيز امتصاصه في الخلايا.',
    domain: 'علم وظائف الأعضاء',
    examples: ['Insulin promotes glycogen synthesis in hepatocytes and glucose uptake in skeletal muscle.']
  },
  {
    id: 'phy-019',
    english: 'Glucagon',
    arabic: 'الجلوكاجون',
    definition: 'هرمون تفرزه خلايا ألفا في البنكرياس لتحفيز تحلل الجليكوجين ورفع مستوى السكر في الدم أثناء الصيام.',
    domain: 'علم وظائف الأعضاء',
    examples: ['Glucagon acts primarily on hepatocytes to stimulate glycogenolysis and gluconeogenesis.']
  },

  // --- علم الأمراض (Pathology) ---
  {
    id: 'pat-010',
    english: 'Myocardial Infarction',
    arabic: 'احتشاء عضلة القلب / الجلطة القلبية',
    definition: 'نخر وموت جزء من عضلة القلب نتيجة انقطاع مفاجئ وحاد في تدفق الدم الشرياني التاجي.',
    domain: 'علم الأمراض',
    abbreviations: ['MI'],
    examples: ['Acute myocardial infarction presents with crushing substernal chest pain and elevated cardiac troponins.']
  },
  {
    id: 'pat-011',
    english: 'Atherosclerosis',
    arabic: 'تصلب الشرايين',
    definition: 'مرض وعائي التهابي مزمن يتميز بتراكم اللويحات الدهنية والكوليسترول والكالسيوم في جدران الشرايين.',
    domain: 'علم الأمراض',
    examples: ['Atherosclerosis of coronary vessels is the primary pathological substrate for ischemic heart disease.']
  },
  {
    id: 'pat-012',
    english: 'Hypertension',
    arabic: 'ارتفاع ضغط الدم',
    definition: 'ارتفاع مستمر ومزمن في ضغط الدم الشرياني (الانقباضي >= 140 أو الانبساطي >= 90 ملم زئبق).',
    domain: 'علم الأمراض',
    abbreviations: ['HTN'],
    examples: ['Uncontrolled essential hypertension is a major risk factor for stroke and chronic kidney failure.']
  },
  {
    id: 'pat-013',
    english: 'Diabetes Mellitus',
    arabic: 'داء السكري',
    definition: 'اضطراب أيضي مزمن يتميز بارتفاع السكر في الدم نتيجة نقص إفراز الأنسولين أو مقاومة الأنسولين أو كليهما.',
    domain: 'علم الأمراض',
    abbreviations: ['DM', 'T1DM', 'T2DM'],
    examples: ['Type 2 diabetes mellitus is characterized by peripheral insulin resistance and progressive beta-cell dysfunction.']
  },
  {
    id: 'pat-014',
    english: 'Pneumonia',
    arabic: 'الالتهاب الرئوي / ذات الرئة',
    definition: 'عدوى والتهاب حاد في النسيج البرانشيمي للرئة يؤدي إلى امتلاء الحويصلات بالإفرازات القيحية والنضحية.',
    domain: 'علم الأمراض',
    examples: ['Community-acquired pneumonia commonly manifests with productive cough, fever, and consolidations on chest radiograph.']
  },
  {
    id: 'pat-015',
    english: 'Stroke',
    arabic: 'السكتة الدماغية / الحادث الوعائي الدماغي',
    definition: 'خلل عصبي حاد ينجم عن انقطاع التروية الدموية عن الدماغ (سكتة إقفارية) أو انفجار وعاء دموي (نزفية).',
    domain: 'علم الأمراض',
    abbreviations: ['CVA'],
    examples: ['Prompt administration of tissue plasminogen activator (tPA) is critical within the first hours of ischemic stroke.']
  },
  {
    id: 'pat-016',
    english: 'Appendicitis',
    arabic: 'التهاب الزائدة الدودية',
    definition: 'التهاب حاد في الزائدة الدودية ناتج عادةً عن انسداد لمعتها بحصاة برازية (Fecalith) أو تضخم لمفاوي.',
    domain: 'علم الأمراض',
    examples: ['Acute appendicitis typically presents with periumbilical pain that subsequently shifts to the right lower quadrant (McBurney\'s point).']
  },
  {
    id: 'pat-017',
    english: 'Cirrhosis',
    arabic: 'تشمع الكبد',
    definition: 'مرحلة متقدمة من التليف الكبدي مع إعادة تشكل عقدي معماري وتدمير الأنسجة الطبيعية.',
    domain: 'علم الأمراض',
    examples: ['Hepatic cirrhosis leads to portal hypertension, ascites, and hepatic encephalopathy.']
  },
  {
    id: 'pat-018',
    english: 'Sepsis',
    arabic: 'إنتان الدم / تعفن الدم',
    definition: 'استجابة مناعية والتهابية مفرطة ومهددة للحياة من الجسم لعدوى ميكروبية تؤدي لقصور متعدد في الأعضاء.',
    domain: 'علم الأمراض',
    examples: ['Septic shock is diagnosed when severe sepsis causes persistent arterial hypotension despite fluid resuscitation.']
  },
  {
    id: 'pat-019',
    english: 'Anemia',
    arabic: 'فقر الدم / الأنيميا',
    definition: 'نقص في عدد خلايا الدم الحمراء السليمة أو انخفاض تركيز الهيموغلوبين عن المعدل الطبيعي.',
    domain: 'علم الأمراض',
    examples: ['Iron deficiency anemia presents with microcytic hypochromic red blood cells on peripheral blood smear.']
  },
  {
    id: 'pat-020',
    english: 'Ischemia',
    arabic: 'الإقفار / نقص التروية الدموية',
    definition: 'عدم كفاية تدفق الدم الشرياني إلى نسيج أو عضو، مما يؤدي إلى حرمان الخلايا من الأكسجين والمغذيات.',
    domain: 'علم الأمراض',
    examples: ['Prolonged cerebral ischemia leads to irreversible neuronal injury and coagulative necrosis.']
  },
  {
    id: 'pat-021',
    english: 'Necrosis',
    arabic: 'النخر / الموت الخلوي النخري',
    definition: 'الموت غير المبرمج للخلايا الحية نتيجة إصابة شديدة أو نقص تروية أو سموم، مصحوباً بالتهاب محيطي.',
    domain: 'علم الأمراض',
    examples: ['Coagulative necrosis is the characteristic histopathological pattern observed in myocardial infarction.']
  },
  {
    id: 'pat-022',
    english: 'Apoptosis',
    arabic: 'الموت الخلوي المبرمج',
    definition: 'موت خلوي فسيولوجي منظم ومنضبط جينياً يزيل الخلايا غير المرغوب فيها دون إحداث تفاعل التهابي.',
    domain: 'علم الأمراض',
    examples: ['Caspase enzymes play a central executing role during the apoptosis pathway.']
  },

  // --- الأدوية (Pharmacology) ---
  {
    id: 'pha-010',
    english: 'Antibiotics',
    arabic: 'المضادات الحيوية',
    definition: 'أدوية كيميائية تثبط نمو البكتيريا (كابحة للجراثيم) أو تقتلها (قاتلة للجراثيم).',
    domain: 'الأدوية',
    examples: ['Overuse of broad-spectrum antibiotics contributes significantly to bacterial drug resistance.']
  },
  {
    id: 'pha-011',
    english: 'Penicillin',
    arabic: 'البنسلين',
    definition: 'مضاد حيوي من عائلة البيتا لاكتام يثبط بناء جدار الخلية البكتيرية عن طريق الارتباط ببروتينات PBP.',
    domain: 'الأدوية',
    examples: ['Penicillin G remains the antibiotic of choice for treating Treponema pallidum infections.']
  },
  {
    id: 'pha-012',
    english: 'Paracetamol',
    arabic: 'الباراسيتامول / أسيتامينوفين',
    definition: 'مسكن وخافض للحرارة شائع يعمل عبر تثبيط تصنيع البروستاغلاندين مركزياً في الجهاز العصبي.',
    domain: 'الأدوية',
    synonyms: ['Acetaminophen'],
    examples: ['Paracetamol overdose causes acute hepatotoxicity through toxic accumulation of NAPQI.']
  },
  {
    id: 'pha-013',
    english: 'Nonsteroidal Anti-inflammatory Drugs',
    arabic: 'مضادات الالتهاب غير الستيرويدية',
    definition: 'فئة دوائية تسكن الألم وتخفض الحرارة وتقلل الالتهاب عن طريق تثبيط إنزيمات الأكسدة الحلقية (COX).',
    domain: 'الأدوية',
    abbreviations: ['NSAIDs'],
    examples: ['Ibuprofen and naproxen are widely prescribed nonsteroidal anti-inflammatory drugs.']
  },
  {
    id: 'pha-014',
    english: 'Beta-Blockers',
    arabic: 'حاصرات بيتا',
    definition: 'أدوية تغلق مستقبلات بيتا الأدرينالية لتقليل معدل ضربات القلب وقوة انقباضه وخفض ضغط الدم.',
    domain: 'الأدوية',
    examples: ['Metoprolol and atenolol are cardioselective beta-1 adrenergic receptor antagonists.']
  },
  {
    id: 'pha-015',
    english: 'ACE Inhibitors',
    arabic: 'مثبطات الإنزيم المحول للأنجيوتنسين',
    definition: 'أدوية تخفض ضغط الدم وتمنع تحول أنجيوتنسين 1 إلى أنجيوتنسين 2 مما يوسع الأوعية ويقلل إفراز الألدوستيرون.',
    domain: 'الأدوية',
    abbreviations: ['ACEi'],
    examples: ['Enalapril and lisinopril are indicated for treating hypertension and congestive heart failure.']
  },
  {
    id: 'pha-016',
    english: 'Statins',
    arabic: 'الستاتينات / خافضات الكوليسترول',
    definition: 'أدوية تثبط إنزيم HMG-CoA reductase المسؤول عن تصنيع الكوليسترول في الكبد لتقليل مخاطر القلب والأوعية.',
    domain: 'الأدوية',
    examples: ['Atorvastatin significantly lowers low-density lipoprotein (LDL) cholesterol levels.']
  },
  {
    id: 'pha-017',
    english: 'Diuretics',
    arabic: 'مدرات البول',
    definition: 'أدوية تحفز الكلى على زيادة طرح الصوديوم والماء في البول لتقليل حجم الدم والسوائل الزائدة.',
    domain: 'الأدوية',
    examples: ['Furosemide is a potent loop diuretic used in pulmonary edema and congestive heart failure.']
  },
  {
    id: 'pha-018',
    english: 'Heparin',
    arabic: 'الهيبارين',
    definition: 'مضاد تخثر سريع المفعول يرتبط بمضاد الثرومبين 3 ويسرع تثبيط الثرومبين والعامل العاشر النشط.',
    domain: 'الأدوية',
    examples: ['Unfractionated heparin is administered parenterally for deep vein thrombosis prophylaxis.']
  },
  {
    id: 'pha-019',
    english: 'Corticosteroids',
    arabic: 'الكورتيكوستيرويدات / الكورتيزون',
    definition: 'أدوية هرمونية مضادة للالتهاب وكابحة للمناعة تحاكي هرمونات قشرة الكظر.',
    domain: 'الأدوية',
    examples: ['Dexamethasone and prednisone are widely utilized to suppress autoimmune and severe inflammatory states.']
  },

  // --- الباطنة والطب السريري (Internal Medicine & Clinical Signs) ---
  {
    id: 'cli-010',
    english: 'Fever',
    arabic: 'الحمى / السخونة',
    definition: 'ارتفاع منظم في درجة حرارة الجسم الأساسية تسيطر عليه منطقة ما تحت المهاد استجابةً للمواد المولدة للحمى (Pyrogens).',
    domain: 'الباطنة والطب السريري',
    synonyms: ['Pyrexia'],
    examples: ['Fever above 38.3°C accompanied by rigors suggests bacteremia or acute systemic infection.']
  },
  {
    id: 'cli-011',
    english: 'Dyspnea',
    arabic: 'ضيق التنفس / الزلة التنفسية',
    definition: 'شعور ذاتي غير مريح أو مؤلم بصعوبة أو جهد في التنفس.',
    domain: 'الباطنة والطب السريري',
    examples: ['Paroxysmal nocturnal dyspnea and orthopnea are classic clinical indicators of left-sided heart failure.']
  },
  {
    id: 'cli-012',
    english: 'Cyanosis',
    arabic: 'الزرقة / التزرق',
    definition: 'تغير لون الجلد والأغشية المخاطية إلى الأزرق أو الأرجواني بسبب زيادة تركيز الهيموغلوبين غير المؤكسج في الدم الشعيري.',
    domain: 'الباطنة والطب السريري',
    examples: ['Central cyanosis affecting the tongue and oral mucosa denotes arterial hypoxemia.']
  },
  {
    id: 'cli-013',
    english: 'Jaundice',
    arabic: 'اليرقان / الصفار',
    definition: 'اصفرار الجلد وبياض العين والأنسجة ناجم عن ترسب صبغة البيليروبين الزائدة في الدم.',
    domain: 'الباطنة والطب السريري',
    synonyms: ['Icterus'],
    examples: ['Scleral icterus becomes clinically perceptible when serum total bilirubin exceeds 2.5 mg/dL.']
  },
  {
    id: 'cli-014',
    english: 'Edema',
    arabic: 'الوذمة / الاستسقاء الموضعي',
    definition: 'تراكم غير طبيعي ومفرط للسوائل في المسافات الخلالية بين خلايا الأنسجة.',
    domain: 'الباطنة والطب السريري',
    examples: ['Pitting edema of the lower extremities frequently complicates congestive heart failure and nephrotic syndrome.']
  },
  {
    id: 'cli-015',
    english: 'Tachycardia',
    arabic: 'تسارع ضربات القلب',
    definition: 'زيادة معدل ضربات القلب أثناء الراحة عن 100 نبضة في الدقيقة.',
    domain: 'الباطنة والطب السريري',
    examples: ['Sinus tachycardia is a physiological compensatory response to hypovolemia, fever, or pain.']
  },
  {
    id: 'cli-016',
    english: 'Bradycardia',
    arabic: 'تباطؤ ضربات القلب',
    definition: 'انخفاض معدل ضربات القلب في الراحة إلى أقل من 60 نبضة في الدقيقة.',
    domain: 'الباطنة والطب السريري',
    examples: ['Third-degree atrioventricular block produces severe symptomatic bradycardia.']
  },
  {
    id: 'cli-017',
    english: 'Hypotension',
    arabic: 'انخفاض ضغط الدم',
    definition: 'هبوط ضغط الدم الشرياني إلى مستوى غير كافٍ لتروية الأعضاء الحيوية (عادة انقباضي < 90 ملم زئبق).',
    domain: 'الباطنة والطب السريري',
    examples: ['Orthostatic hypotension is diagnosed when systolic blood pressure drops by 20 mmHg upon standing.']
  },

  // --- المختبرات والتحاليل الطبية (Clinical Labs) ---
  {
    id: 'lab-010',
    english: 'Complete Blood Count',
    arabic: 'تعداد الدم الكامل / فحص صورة الدم',
    definition: 'تحليل مخبري يقيس مكونات الدم الرئيسية: كريات الدم الحمر، البيض، الصفائح، والهيموغلوبين.',
    domain: 'المختبرات الطبية',
    abbreviations: ['CBC'],
    examples: ['The CBC revealed leukocytosis with a left shift indicating acute bacterial infection.']
  },
  {
    id: 'lab-011',
    english: 'Hemoglobin',
    arabic: 'الهيموغلوبين / خضاب الدم',
    definition: 'البروتين الغني بالحديد الموجود داخل كريات الدم الحمراء والمسؤول عن نقل الأكسجين من الرئتين إلى الأنسجة.',
    domain: 'المختبرات الطبية',
    abbreviations: ['Hb', 'Hgb'],
    examples: ['Normal adult hemoglobin ranges from 13.5 to 17.5 g/dL in men and 12.0 to 15.5 g/dL in women.']
  },
  {
    id: 'lab-012',
    english: 'Platelets',
    arabic: 'الصفائح الدموية',
    definition: 'شظايا خلوية صغيرة عديمة النواة تدور في الدم وتلعب دوراً أساسياً في التخثر ووقف النزيف.',
    domain: 'المختبرات الطبية',
    synonyms: ['Thrombocytes'],
    abbreviations: ['PLT'],
    examples: ['Thrombocytopenia (low platelet count) markedly elevates the risk of spontaneous hemorrhages.']
  },
  {
    id: 'lab-013',
    english: 'Creatinine',
    arabic: 'الكرياتينين',
    definition: 'مخلف أيضي ناجم عن تكسر فوسفات الكرياتين في العضلات يطرح بالكامل عبر الكلى ويقاس لتقييم وظيفتها.',
    domain: 'المختبرات الطبية',
    abbreviations: ['Cr'],
    examples: ['A doubling of baseline serum creatinine signifies an acute kidney injury stage.']
  },
  {
    id: 'lab-014',
    english: 'Troponin',
    arabic: 'التروبونين',
    definition: 'بروتين داخل خلايا عضلة القلب يُفرز في الدم عند حدوث نخر أو تلف قلبي ويعد المعيار الذهبي لتشخيص الجلطة القلبية.',
    domain: 'المختبرات الطبية',
    abbreviations: ['cTnI', 'cTnT'],
    examples: ['High-sensitivity cardiac troponin levels rise within 2 to 3 hours after acute myocardial infarction.']
  },
  {
    id: 'lab-015',
    english: 'Erythrocyte Sedimentation Rate',
    arabic: 'سرعة ترسب الدم / معدل تثفل الكريات الحمر',
    definition: 'فحص دموي غير نوعي يقيس سرعة استقرار كريات الدم الحمراء ويعكس وجود التهاب حاد أو مزمن.',
    domain: 'المختبرات الطبية',
    abbreviations: ['ESR'],
    examples: ['A markedly elevated ESR (>100 mm/hr) raises suspicion of temporal arteritis or osteomyelitis.']
  },
  {
    id: 'lab-016',
    english: 'C-Reactive Protein',
    arabic: 'البروتين الارتكاسي سي',
    definition: 'بروتين طور حاد يفرزه الكبد بسرعة كاستجابة للالتهابات والإنتانات والأنسجة التالفة.',
    domain: 'المختبرات الطبية',
    abbreviations: ['CRP'],
    examples: ['CRP levels increase within hours of bacterial infection and decline rapidly as inflammation subsides.']
  },

  // --- السوابق واللواحق الطبية (Prefixes & Suffixes) ---
  {
    id: 'pre-001',
    english: 'Hypo-',
    arabic: 'نقص / انخفاض / تحت',
    definition: 'سابقة طبية تدل على انخفاض أو نقص أو موضع تحتي (مثل Hypoglycemia: نقص سكر الدم، Hypoxia: نقص الأكسجين).',
    domain: 'الباطنة والطب السريري',
    examples: ['Hypokalemia denotes an abnormally low plasma concentration of potassium.']
  },
  {
    id: 'pre-002',
    english: 'Hyper-',
    arabic: 'فرط / زيادة / فوق',
    definition: 'سابقة طبية تدل على زيادة أو ارتفاع مفرط (مثل Hyperglycemia: فرط سكر الدم، Hypertension: ارتفاع الضغط).',
    domain: 'الباطنة والطب السريري',
    examples: ['Hyperthyroidism is characterized by excessive production of thyroid hormones.']
  },
  {
    id: 'suf-001',
    english: '-itis',
    arabic: 'التهاب',
    definition: 'لاحقة طبية تدل على حدوث التهاب في العضو أو النسيج (مثل Appendicitis: التهاب الزائدة، Hepatitis: التهاب الكبد، Gastritis: التهاب المعدة).',
    domain: 'علم الأمراض',
    examples: ['Dermatitis, bronchitis, and encephalitis all designate inflammation of their respective tissues.']
  },
  {
    id: 'suf-002',
    english: '-ectomy',
    arabic: 'استئصال جراحي',
    definition: 'لاحقة طبية تدل على الاستئصال الجراحي التام أو الجزئي لعضو (مثل Appendectomy: استئصال الزائدة، Cholecystectomy: استئصال المرارة).',
    domain: 'الجراحة العامة',
    examples: ['Mastectomy refers to the surgical removal of breast tissue.']
  },
  {
    id: 'suf-003',
    english: '-emia',
    arabic: 'في الدم / حالة دموية',
    definition: 'لاحقة طبية تدل على وجود مادة أو حالة في الدم (مثل Anemia: فقر الدم، Bacteremia: وجود بكتيريا في الدم، Uremia: يوريميا).',
    domain: 'أمراض الدم',
    examples: ['Leukemia is a malignant neoplasm of the blood-forming hematopoietic tissues.']
  },
  {
    id: 'suf-004',
    english: '-oma',
    arabic: 'ورم / كتلة',
    definition: 'لاحقة طبية تدل على ورم أو كتلة نسيجية (مثل Carcinoma: سرطان ظهاري، Adenoma: ورم غدي، Lipoma: ورم شحمي حميد).',
    domain: 'علم الأمراض',
    examples: ['Melanoma is a highly aggressive malignant tumor arising from melanocytes.']
  },
  {
    id: 'suf-005',
    english: '-pathy',
    arabic: 'اعتلال / مرض',
    definition: 'لاحقة طبية تدل على مرض أو اعتلال في عضو معين (مثل Neuropathy: اعتلال الأعصاب، Cardiomyopathy: اعتلال عضلة القلب، Nephropathy: اعتلال الكلى).',
    domain: 'علم الأمراض',
    examples: ['Diabetic nephropathy is a principal cause of end-stage renal disease worldwide.']
  },
  // --- الباطنة والقلب (Cardiology & Internal Medicine) ---
  {
    id: 'card-101',
    english: 'Atherosclerosis',
    arabic: 'التصلب العصيدي / تصلب الشرايين',
    definition: 'تراكم اللويحات الشحمية والكولسترول في جدران الشرايين مسبباً تضيقها ونقص التروية الدموية للأنسجة.',
    domain: 'الباطنة والطب السريري',
    synonyms: ['Arteriosclerotic Vascular Disease'],
    examples: ['Atherosclerosis is the primary underlying cause of coronary artery disease and ischemic stroke.']
  },
  {
    id: 'card-102',
    english: 'Heart Failure',
    arabic: 'قصور القلب / هبوط القلب',
    definition: 'عجز عضلة القلب عن ضخ كميات كافية من الدم لتلبية احتياجات الجسم الاستقلابية أو الامتلاء بصورة طبيعية.',
    domain: 'الباطنة والطب السريري',
    abbreviations: ['HF', 'CHF'],
    examples: ['Congestive heart failure leads to pulmonary congestion and peripheral edema.']
  },
  {
    id: 'card-103',
    english: 'Atrial Fibrillation',
    arabic: 'الرجفان الأذيني',
    definition: 'اضطراب نظم قلبي فوق بطيني سريع وغير منتظم يؤدي إلى انقباض غير فعال للأذينين وزيادة خطر الخثرات الدماغية.',
    domain: 'الباطنة والطب السريري',
    abbreviations: ['AF', 'AFib'],
    examples: ['Patients with atrial fibrillation require anticoagulation therapy to prevent thromboembolism.']
  },
  {
    id: 'card-104',
    english: 'Pericarditis',
    arabic: 'التهاب التأمور',
    definition: 'التهاب الغشاء الليفي المحيط بالقلب مترافقاً مع ألم صدري حاد واحتكاك تأموري وتغيرات في تخطيط القلب.',
    domain: 'الباطنة والطب السريري',
    examples: ['Acute pericarditis typically presents with pleuritic chest pain that improves when leaning forward.']
  },
  {
    id: 'card-105',
    english: 'Endocarditis',
    arabic: 'التهاب الشغاف',
    definition: 'التهاب خمجي يصيب بطانة القلب الداخلية وصماماته ناتج غالباً عن عدوى بكتيرية تؤدي لتشكل تنبتات (Vegetations).',
    domain: 'الباطنة والطب السريري',
    abbreviations: ['IE'],
    examples: ['Infective endocarditis is confirmed by blood cultures and echocardiographic evidence of vegetations.']
  },
  {
    id: 'card-106',
    english: 'Cardiomyopathy',
    arabic: 'اعتلال عضلة القلب',
    definition: 'مرض يصيب عضلة القلب مباشرة ويؤدي لتضخمها أو توسعها أو تيبسها دون وجود مرض شرياني إكليلي مسبب.',
    domain: 'الباطنة والطب السريري',
    synonyms: ['Myocardiopathy'],
    examples: ['Dilated cardiomyopathy and hypertrophic cardiomyopathy are the most frequent presentations.']
  },
  {
    id: 'card-107',
    english: 'Aortic Stenosis',
    arabic: 'تضيق الصمام الأبهري',
    definition: 'تضيق فتحة الصمام الأبهري مما يعيق تدفق الدم من البطين الأيسر إلى الأبهر أثناء الانقباض.',
    domain: 'الباطنة والطب السريري',
    abbreviations: ['AS'],
    examples: ['The clinical triad of severe aortic stenosis includes angina, syncope, and heart failure.']
  },
  // --- الجهاز التنفسي (Pulmonology & Respiratory) ---
  {
    id: 'pulm-101',
    english: 'Asthma',
    arabic: 'الربو القصبي',
    definition: 'اضطراب التهابي مزمن في المسالك الهوائية يتميز بفرط الاستجابة وتضيق قصبي عكوس ونوبات أزيز وضيق تنفس.',
    domain: 'الباطنة والطب السريري',
    synonyms: ['Bronchial Asthma'],
    examples: ['Inhaled corticosteroids and beta-agonists form the cornerstone of asthma management.']
  },
  {
    id: 'pulm-102',
    english: 'Chronic Obstructive Pulmonary Disease',
    arabic: 'الداء الرئوي الانسدادي المزمن',
    definition: 'مرض تنفسي شائع يتصف بأعراض مستمرة وانسداد مزمن غير عكوس تماماً في تدفق الهواء داخل الرئتين.',
    domain: 'الباطنة والطب السريري',
    abbreviations: ['COPD'],
    examples: ['Cigarette smoking is the predominant etiology of chronic obstructive pulmonary disease.']
  },
  {
    id: 'pulm-103',
    english: 'Pulmonary Embolism',
    arabic: 'الانصمام الرئوي / الجلطة الرئوية',
    definition: 'انسداد في الشريان الرئوي أو أحد فروعه ناتج غالباً عن خثرة دموية منتقلة من أوردة الساقين العميقة.',
    domain: 'الباطنة والطب السريري',
    abbreviations: ['PE'],
    examples: ['CT pulmonary angiography is the diagnostic gold standard for confirming pulmonary embolism.']
  },
  {
    id: 'pulm-104',
    english: 'Pneumothorax',
    arabic: 'استرواح الصدر / الصدر المصلوب بالهواء',
    definition: 'وجود غير طبيعي للهواء في التجويف الجنبي بين الرئة وجدار الصدر مسبباً انخماص الرئة الجزئي أو الكلي.',
    domain: 'الباطنة والطب السريري',
    examples: ['Tension pneumothorax requires immediate emergency needle decompression to relieve mediastinal shift.']
  },
  {
    id: 'pulm-105',
    english: 'Pneumonia',
    arabic: 'ذات الرئة / الالتهاب الرئوي',
    definition: 'عدوى حادة تصيب النسيج الرئوي والأسناخ مسببة امتلاءها بالنضح الالتهابي وتصلداً نسيجياً (Consolidation).',
    domain: 'الباطنة والطب السريري',
    abbreviations: ['CAP', 'HAP'],
    examples: ['Community-acquired pneumonia is frequently triggered by Streptococcus pneumoniae.']
  },
  {
    id: 'pulm-106',
    english: 'Pleural Effusion',
    arabic: 'الانصباب الجنبي',
    definition: 'تراكم غير طبيعي للسوائل في الحيز الجنبي المحيط بالرئتين سواء كان ارتشاحياً (Transudative) أو نضيحياً (Exudative).',
    domain: 'الباطنة والطب السريري',
    examples: ['Diagnostic thoracentesis differentiates between transudative and exudative pleural effusion.']
  },
  // --- الجهاز الهضمي والكبد (Gastroenterology & Hepatology) ---
  {
    id: 'gast-101',
    english: 'Cirrhosis',
    arabic: 'تشمع الكبد',
    definition: 'المرحلة المتأخرة من التليف الكبدي المترقي مع تشكل عقيدات تجددية وتخرب البنية الوعائية والمعمارية للكبد.',
    domain: 'الباطنة والطب السريري',
    examples: ['Portal hypertension, ascites, and hepatic encephalopathy are life-threatening sequelae of cirrhosis.']
  },
  {
    id: 'gast-102',
    english: 'Hepatitis',
    arabic: 'التهاب الكبد',
    definition: 'التهاب يصيب خلايا الكبد وينجم عن عدوى فيروسية (A, B, C) أو سموم دوائية أو استجابة مناعية ذاتية.',
    domain: 'الباطنة والطب السريري',
    examples: ['Viral hepatitis B and C are leading contributors to chronic liver disease and hepatocellular carcinoma.']
  },
  {
    id: 'gast-103',
    english: 'Peptic Ulcer Disease',
    arabic: 'داء القرحة الهضمية',
    definition: 'تآكل في الغشاء المخاطي المبطن للمعدة أو الإثني عشر يمتد إلى الطبقة العضلية المخاطية بفعل الحمض والبيبسين.',
    domain: 'الباطنة والطب السريري',
    abbreviations: ['PUD'],
    examples: ['Helicobacter pylori infection and extensive NSAID ingestion are primary culprits in peptic ulcer disease.']
  },
  {
    id: 'gast-104',
    english: 'Cholecystitis',
    arabic: 'التهاب المرارة',
    definition: 'التهاب جدار المرارة يحدث غالباً نتيجة انسداد القناة المرارية بحصاة صفراوية (Calculous cholecystitis).',
    domain: 'الجراحة العامة',
    examples: ['Acute cholecystitis manifests with severe right upper quadrant abdominal pain and positive Murphy sign.']
  },
  {
    id: 'gast-105',
    english: 'Pancreatitis',
    arabic: 'التهاب البنكرياس',
    definition: 'التهاب نسيج البنكرياس ينجم عن التفعيل المبكر للإنزيمات الهاضمة داخل الغدة نفسها محدثاً تنخراً وهضماً ذاتياً.',
    domain: 'الباطنة والطب السريري',
    examples: ['Elevated serum lipase and amylase levels confirm acute pancreatitis in clinical practice.']
  },
  {
    id: 'gast-106',
    english: 'Crohn Disease',
    arabic: 'داء كرون',
    definition: 'مرض التهابي أمعائي مزمن يصيب أي جزء من الجهاز الهضمي من الفم للشرج ويتميز بآفات متقطعة ومخترقة لكامل الجدار.',
    domain: 'الباطنة والطب السريري',
    synonyms: ['Regional Enteritis'],
    examples: ['Transmural inflammation and skip lesions distinguish Crohn disease from ulcerative colitis.']
  },
  {
    id: 'gast-107',
    english: 'Ulcerative Colitis',
    arabic: 'التهاب القولون التقرحي',
    definition: 'مرض التهابي مزمن يقتصر على الغشاء المخاطي للقولون والمستقيم ويتسم ببدء مستمر من المستقيم نحو القولون.',
    domain: 'الباطنة والطب السريري',
    abbreviations: ['UC'],
    examples: ['Bloody diarrhea and mucosal friability are hallmark clinical signs of active ulcerative colitis.']
  },
  // --- الكلى والمسالك البولية (Nephrology & Urology) ---
  {
    id: 'neph-101',
    english: 'Chronic Kidney Disease',
    arabic: 'داء الكلى المزمن',
    definition: 'فقدان تدريجي ودائم لوظائف الكلى على مدى أشهر أو سنوات يتم تقييمه بانخفاض معدل الترشيح الكبيبي (eGFR).',
    domain: 'الباطنة والطب السريري',
    abbreviations: ['CKD'],
    examples: ['Hypertension and diabetes mellitus represent the most prevalent causes of chronic kidney disease.']
  },
  {
    id: 'neph-102',
    english: 'Acute Kidney Injury',
    arabic: 'القصور الكلوي الحاد / أذية الكلى الحادة',
    definition: 'انخفاض سريع ومفاجئ في الوظيفة الكلوية خلال ساعات أو أيام يؤدي لتراكم الفضلات النيتروجينية واضطراب الشوارد.',
    domain: 'الباطنة والطب السريري',
    abbreviations: ['AKI'],
    examples: ['Prerenal azotemia caused by hypovolemia accounts for a vast proportion of acute kidney injury cases.']
  },
  {
    id: 'neph-103',
    english: 'Glomerulonephritis',
    arabic: 'التهاب كبيبات الكلى',
    definition: 'مجموعة من الأمراض المناعية التي تصيب كبيبات الكلى وتتظاهر إما بمتلازمة كلوية (Nephrotic) أو كبيبية (Nephritic).',
    domain: 'الباطنة والطب السريري',
    abbreviations: ['GN'],
    examples: ['Post-streptococcal glomerulonephritis typically develops following pharyngitis or impetigo.']
  },
  {
    id: 'neph-104',
    english: 'Nephrotic Syndrome',
    arabic: 'المتلازمة النفروتية / الكلائية',
    definition: 'متلازمة سريرية تتميز ببيلة بروتينية جسيمة (>3.5g/24h) ونقص ألبومين الدم ووذمات معممة وفرط كولسترول الدم.',
    domain: 'الباطنة والطب السريري',
    examples: ['Minimal change disease is the leading etiology of nephrotic syndrome in pediatric populations.']
  },
  {
    id: 'neph-105',
    english: 'Pyelonephritis',
    arabic: 'التهاب الحويضة والكلية',
    definition: 'عدوى بكتيرية تصاعدية تصيب حويضة الكلى والنسيج الخلالي الكلوي مترافقة مع حمى وعرواءات وألم في الخاصرة.',
    domain: 'الباطنة والطب السريري',
    examples: ['Acute pyelonephritis requires targeted parenteral or oral antimicrobial therapy.']
  },
  // --- علم الأعصاب (Neurology) ---
  {
    id: 'neur-101',
    english: 'Stroke',
    arabic: 'السكتة الدماغية / الحادث الوعائي الدماغي',
    definition: 'اضطراب عصبي حاد ينجم عن انقطاع تدفق الدم لجزء من الدماغ (إقفاري) أو تمزق وعاء دموي دماغي (نزفي).',
    domain: 'الباطنة والطب السريري',
    abbreviations: ['CVA'],
    synonyms: ['Cerebrovascular Accident'],
    examples: ['Time is brain: acute ischemic stroke eligible for thrombolysis must be evaluated expeditiously.']
  },
  {
    id: 'neur-102',
    english: 'Multiple Sclerosis',
    arabic: 'التصلب المتعدد / اللويحي',
    definition: 'مرض مناعي ذاتي مزمن يصيب الجهاز العصبي المركزي ويتميز بنزع الميالين والتنكس المحواري في مناطق متعددة.',
    domain: 'الباطنة والطب السريري',
    abbreviations: ['MS'],
    examples: ['Oligoclonal bands in the cerebrospinal fluid and MRI plaques are diagnostic features of multiple sclerosis.']
  },
  {
    id: 'neur-103',
    english: 'Parkinson Disease',
    arabic: 'داء باركنسون / الشلل الرعاش',
    definition: 'اضطراب تنكسي عصبي ناتج عن موت الخلايا العصبية المفرزة للدوبامين في المادة السوداء (Substantia nigra).',
    domain: 'الباطنة والطب السريري',
    abbreviations: ['PD'],
    examples: ['Resting tremor, cogwheel rigidity, bradykinesia, and postural instability characterize Parkinson disease.']
  },
  {
    id: 'neur-104',
    english: 'Alzheimer Disease',
    arabic: 'داء ألزهايمر',
    definition: 'اضطراب تنكسي عصبي مترقٍ يُعد السبب الأكثر شيوعاً للخرف، ويتميز بتراكم لويحات بيتا أميلويد وتشابكات تاو.',
    domain: 'الباطنة والطب السريري',
    abbreviations: ['AD'],
    examples: ['Early manifestation of Alzheimer disease involves subtle impairment in forming short-term memories.']
  },
  {
    id: 'neur-105',
    english: 'Meningitis',
    arabic: 'التهاب السحايا',
    definition: 'التهاب حاد في الأغشية الواقية المحيطة بالدماغ والنخاع الشوكي (الأم الجافية والعنكبوتية والحنون).',
    domain: 'الباطنة والطب السريري',
    examples: ['Lumbar puncture is the mandatory diagnostic tool to identify bacterial versus viral meningitis.']
  },
  {
    id: 'neur-106',
    english: 'Epilepsy',
    arabic: 'الصرع',
    definition: 'اضطراب عصبي دماغي يتميز بنوبات متكررة وغير محرضة ناجمة عن نشاط كهربائي غير طبيعي ومفرط في الخلايا العصبية.',
    domain: 'الباطنة والطب السريري',
    examples: ['Antiepileptic medications modulate ion channels or neurotransmitter pathways to prevent recurrent seizures.']
  },
  // --- الغدد الصماء والتمثيل الغذائي (Endocrinology & Metabolism) ---
  {
    id: 'endo-101',
    english: 'Diabetes Mellitus',
    arabic: 'داء السكري',
    definition: 'اضطراب استقلابي مزمن يتميز بفرط سكر الدم المستمر الناجم عن عوز إفراز الإنسولين أو مقاومة الأنسجة لعمله أو كليهما.',
    domain: 'الباطنة والطب السريري',
    abbreviations: ['DM', 'T1D', 'T2D'],
    examples: ['Type 1 diabetes results from autoimmune destruction of pancreatic beta cells, necessitating exogenous insulin.']
  },
  {
    id: 'endo-102',
    english: 'Diabetic Ketoacidosis',
    arabic: 'الحماض الكيتوني السكري',
    definition: 'مضاعفة حادة مهددة للحياة لداء السكري تتميز بفرط السكر، الحماض الاستقلابي، وارتفاع الكيتونات في الدم والبول.',
    domain: 'الباطنة والطب السريري',
    abbreviations: ['DKA'],
    examples: ['Fluid resuscitation and continuous intravenous insulin infusion are the critical initial steps in managing DKA.']
  },
  {
    id: 'endo-103',
    english: 'Hyperthyroidism',
    arabic: 'فرط نشاط الغدة الدرقية',
    definition: 'زيادة إفراز وتراكيز هرمونات الدرقية (T3 و T4) في الدوران مسببة تسارع الاستقلاب ونقص الوزن وخفقان القلب.',
    domain: 'الباطنة والطب السريري',
    examples: ['Graves disease is the most frequent cause of hyperthyroidism, mediated by TSH receptor autoantibodies.']
  },
  {
    id: 'endo-104',
    english: 'Hypothyroidism',
    arabic: 'قصور الغدة الدرقية',
    definition: 'نقص إفراز هرمونات الغدة الدرقية مما يؤدي لتباطؤ العمليات الاستقلابية والإرهاق وزيادة الوزن وعدم تحمل البرد.',
    domain: 'الباطنة والطب السريري',
    examples: ['Hashimoto thyroiditis represents the leading autoimmune etiology of primary hypothyroidism.']
  },
  {
    id: 'endo-105',
    english: 'Cushing Syndrome',
    arabic: 'متلازمة كوشينغ',
    definition: 'حالة سريرية تنجم عن التعرض المفرط والمطول لمستويات مرتفعة من هرمون الكورتيزول (الكورتيكوستيرويدات).',
    domain: 'الباطنة والطب السريري',
    examples: ['Moon facies, central adiposity, buffalo hump, and purple cutaneous striae indicate Cushing syndrome.']
  },
  // --- علم الأدوية (Pharmacology) ---
  {
    id: 'phar-101',
    english: 'Beta-Blocker',
    arabic: 'حاصرات بيتا',
    definition: 'فئة دوائية تغلق مستقبلات بيتا الأدرينالية لتخفيض معدل ضربات القلب وضغط الدم والعبء على العضلة القلبية.',
    domain: 'الأدوية',
    abbreviations: ['BB'],
    examples: ['Metoprolol and carvedilol improve survival in patients with heart failure with reduced ejection fraction.']
  },
  {
    id: 'phar-102',
    english: 'ACE Inhibitor',
    arabic: 'مثبطات الإنزيم المحول للأنجيوتنسين',
    definition: 'أدوية تثبط تحويل أنجيوتنسين I إلى أنجيوتنسين II مسببة توسع الأوعية وانخفاض ضغط الدم وحماية الكلى.',
    domain: 'الأدوية',
    abbreviations: ['ACEI'],
    examples: ['Enalapril and lisinopril are frontline therapeutics for hypertension and diabetic nephropathy.']
  },
  {
    id: 'phar-103',
    english: 'Statin',
    arabic: 'الستاتينات / خافضات الكولسترول',
    definition: 'مثبطات إنزيم HMG-CoA reductase المستخدمة لتخفيض كولسترول البروتين الشحمي منخفض الكثافة (LDL-C).',
    domain: 'الأدوية',
    examples: ['Atorvastatin reduces the incidence of cardiovascular events and stabilizes atherosclerotic plaques.']
  },
  {
    id: 'phar-104',
    english: 'Antibiotic',
    arabic: 'مضاد حيوي',
    definition: 'مادة كيميائية تقتل البكتيريا أو تثبط نموها دون إيذاء الخلايا البشرية.',
    domain: 'الأدوية',
    examples: ['Overuse of antibiotics accelerates bacterial resistance, underscoring antimicrobial stewardship.']
  },
  {
    id: 'phar-105',
    english: 'Anticoagulant',
    arabic: 'مضاد تخثر',
    definition: 'دواء يمنع أو يقلل من تخثر الدم عن طريق تثبيط عوامل التخثر مثل الثرومبين أو العامل Xa.',
    domain: 'الأدوية',
    examples: ['Warfarin and direct oral anticoagulants (DOACs) protect against embolic stroke in atrial fibrillation.']
  },
  {
    id: 'phar-106',
    english: 'Proton Pump Inhibitor',
    arabic: 'مثبطات مضخة البروتون',
    definition: 'أدوية تثبط إفراز حمض الهيدروكلوريك في المعدة بصورة فعالة عن طريق إيقاف مضخة H+/K+ ATPase.',
    domain: 'الأدوية',
    abbreviations: ['PPI'],
    examples: ['Omeprazole and pantoprazole promote mucosal healing in gastroesophageal reflux and peptic ulcers.']
  },
  {
    id: 'phar-107',
    english: 'Corticosteroid',
    arabic: 'كورتيكوستيرويد / ستيرويد قشري',
    definition: 'فئة من الهرمونات الستيرويدية والأدوية المشابهة لها ذات تأثير قوي مضاد للالتهاب ومثبط للمناعة.',
    domain: 'الأدوية',
    examples: ['Prednisone and dexamethasone suppress severe inflammatory cascades in autoimmune diseases.']
  },
  // --- علم أمراض الدم والمختبرات (Hematology & Clinical Labs) ---
  {
    id: 'hema-101',
    english: 'Anemia',
    arabic: 'فقر الدم / الأنيميا',
    definition: 'انخفاض في تركيز الهيموغلوبين أو عدد خلايا الدم الحمراء مما يقلل من قدرة الدم على نقل الأكسجين للأنسجة.',
    domain: 'أمراض الدم',
    examples: ['Iron deficiency anemia is the most common nutritional deficiency worldwide, exhibiting microcytic hypochromic red cells.']
  },
  {
    id: 'hema-102',
    english: 'Leukemia',
    arabic: 'ابيضاض الدم / اللوكيميا',
    definition: 'ورم خبيث يصيب النسج المكونة للدم في نقي العظام مما يؤدي لإنتاج مفرط لخلايا دم بيضاء غير ناضجة أو شاذة.',
    domain: 'أمراض الدم',
    examples: ['Acute lymphoblastic leukemia (ALL) predominantly affects children and achieves high remission rates with chemotherapy.']
  },
  {
    id: 'hema-103',
    english: 'Thrombocytopenia',
    arabic: 'قلة الصفيحات الدموية',
    definition: 'انخفاض عدد الصفيحات الدموية في الدوران إلى أقل من 150,000/ميكرولتر مما يزيد من خطر النزف العفوي أو الرضي.',
    domain: 'أمراض الدم',
    examples: ['Immune thrombocytopenia (ITP) arises from autoantibody destruction of platelet surface glycoproteins.']
  },
  {
    id: 'hema-104',
    english: 'Hemoglobin',
    arabic: 'الهيموغلوبين / خضاب الدم',
    definition: 'البروتين الحاوي على الحديد داخل كريات الدم الحمراء والمسؤول عن ربط ونقل الأكسجين من الرئتين إلى الأنسجة.',
    domain: 'أمراض الدم',
    abbreviations: ['Hb', 'Hgb'],
    examples: ['Normal adult hemoglobin concentration ranges between 13.5 and 17.5 g/dL in males.']
  },
  {
    id: 'hema-105',
    english: 'Complete Blood Count',
    arabic: 'تعداد الدم الكامل',
    definition: 'فحص مخبري شامل يقيس عدد خلايا الدم الحمراء والبيضاء والصفيحات ونسبة الهيماتوكريت ومؤشرات الكريات الحمر.',
    domain: 'المختبرات الطبية',
    abbreviations: ['CBC'],
    examples: ['A standard CBC evaluation guides clinical workup in infection, anemia, and hematologic malignancies.']
  },
  {
    id: 'hema-106',
    english: 'Troponin',
    arabic: 'التروبونين القلبي',
    definition: 'بروتين بنيوي في الألياف العضلية القلبية يُعد المشعر الحيوي الأدق والأول لتشخيص النخر العضلي القلبي واحتشاء العضلة.',
    domain: 'المختبرات الطبية',
    abbreviations: ['cTnI', 'cTnT'],
    examples: ['High-sensitivity cardiac troponin detects microscopic myocardial injury within hours of symptom onset.']
  },
  // --- علم الأحياء الدقيقة والمناعة (Microbiology & Immunology) ---
  {
    id: 'micr-101',
    english: 'Sepsis',
    arabic: 'الإنتان الدموي / تعفن الدم',
    definition: 'خلل وظيفي عضوي مهدد للحياة ناجم عن استجابة مناعية غير متوازنة ومضطربة لعدوى ميكروبية.',
    domain: 'طب الطوارئ والعناية المركزة',
    examples: ['Early recognition and prompt administration of broad-spectrum antimicrobials are life-saving in sepsis.']
  },
  {
    id: 'micr-102',
    english: 'Antibody',
    arabic: 'الجسم المضاد / الضد المناعي',
    definition: 'بروتين وقائي من الغلوبولينات المناعية تفرزه الخلايا البلازمية للتعرف على مستضدات معينة وتحييدها.',
    domain: 'علم المناعة',
    abbreviations: ['Ab', 'Ig'],
    examples: ['Immunoglobulin G (IgG) provides the predominant secondary humoral immune response.']
  },
  {
    id: 'micr-103',
    english: 'Phagocytosis',
    arabic: 'البلعمة الخلوية',
    definition: 'العملية التي تبتلع فيها الخلايا المناعية (كالبلعميات والعدلات) الجسيمات الغريبة والكائنات الدقيقة وتدمرها.',
    domain: 'علم المناعة',
    examples: ['Opsonization of encapsulated bacteria enhances recognition and phagocytosis by neutrophils.']
  },
  {
    id: 'micr-104',
    english: 'Bacteremia',
    arabic: 'تجرثم الدم / وجود البكتيريا في الدم',
    definition: 'وجود بكتيريا حية وقابلة للتكاثر في مجرى الدم المحيطي يمكن تأكيدها عبر زراعة الدم.',
    domain: 'الأحياء الدقيقة',
    examples: ['Transient bacteremia can occur following dental procedures or vigorous mastication.']
  },
  // --- الجراحة والطب الإجرائي (Surgery & Procedures) ---
  {
    id: 'surg-101',
    english: 'Appendectomy',
    arabic: 'استئصال الزائدة الدودية',
    definition: 'عملية جراحية لاستئصال الزائدة الدودية الملتهبة تجرى إما عبر التنظير البطني أو الجراحة المفتوحة.',
    domain: 'الجراحة العامة',
    examples: ['Laparoscopic appendectomy provides faster postoperative recovery compared to open surgery.']
  },
  {
    id: 'surg-102',
    english: 'Laparotomy',
    arabic: 'بضع البطن / فتح البطن الجراحي',
    definition: 'شق جراحي واسع عبر جدار البطن لإتاحة الوصول المباشر والفحص الاستقصائي للأحشاء البطنية.',
    domain: 'الجراحة العامة',
    examples: ['Exploratory laparotomy is indicated for hemodynamically unstable patients with penetrating abdominal trauma.']
  },
  {
    id: 'surg-103',
    english: 'Endotracheal Intubation',
    arabic: 'تنبيب الرغامي',
    definition: 'إدخال أنبوب مرن عبر الفم أو الأنف إلى القصبة الهوائية لتأمين مجرى تنفسي مفتوح والتهوية الميكانيكية.',
    domain: 'طب الطوارئ والعناية المركزة',
    abbreviations: ['ETT'],
    examples: ['Endotracheal intubation is required to protect the airway in comatose patients with Glasgow Coma Scale below 8.']
  },
  {
    id: 'surg-104',
    english: 'Biopsy',
    arabic: 'الخزعة النسيجية',
    definition: 'أخذ عينة من نسيج أو خلايا من الجسم الحي لفحصها مجهرياً وتحديد التشخيص المرضي بدقة.',
    domain: 'علم الأمراض',
    examples: ['A core needle biopsy provides histologic architecture necessary for grading neoplastic lesions.']
  },
  {
    id: 'surg-105',
    english: 'Tracheostomy',
    arabic: 'فغر الرغامي / شق القصبة الهوائية',
    definition: 'إجراء جراحي يتم فيه إنشاء فتحة في الرغامي من مقدمة العنق لإدخال أنبوب تهوية في حالات الانسداد أو التنبيب المديد.',
    domain: 'الأنف والأذن والحنجرة',
    examples: ['Elective tracheostomy is performed for patients requiring prolonged mechanical ventilation in the ICU.']
  },
  // --- علم الأجنة والتكاثر الخلوي (Embryology & Reproductive Biology) ---
  {
    id: 'emb-101',
    english: 'Ovulation',
    arabic: 'الإباضة',
    definition: 'انطلاق البويضة الناضجة من الجريب المبيضي الناضج باتجاه قناة فالوب استعداداً للإخصاب.',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-102',
    english: 'Ovum',
    arabic: 'البويضة',
    definition: 'الخلية التناسلية الأنثوية الناضجة أحادية الصيغة الصبغية.',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-103',
    english: 'Diameter',
    arabic: 'القطر',
    definition: 'المسافة المستقيمة المارة عبر مركز البنية الدائرية أو الخلية.',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-104',
    english: 'Picked',
    arabic: 'تُلتقط',
    definition: 'تُلتقط وتُسحب بواسطة الأهداب الأنبوبية لقناة فالوب.',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-105',
    english: 'Tubal',
    arabic: 'الأنبوبية',
    definition: 'متعلق بقناة فالوب أو البوق الرحمي.',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-106',
    english: 'Fimbriae',
    arabic: 'الأهداب',
    definition: 'زوائد إصبعية الشكل في الطرف القمعي لقناة فالوب تلتقط البويضة عند الإباضة.',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-107',
    english: 'Sperm',
    arabic: 'الحيوان المنوي',
    definition: 'الخلية التناسلية الذكرية المتحركة المسؤولة عن إخصاب البويضة.',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-108',
    english: 'Release',
    arabic: 'يفرز',
    definition: 'إطلاق أو تحرير مادة كيميائية أو إنزيمية من الخلية أو الحويصلة.',
    domain: 'علم وظائف الأعضاء'
  },
  {
    id: 'emb-109',
    english: 'Enzyme',
    arabic: 'إنزيم',
    definition: 'بروتين محفز يسرّع التفاعلات الحيوية والكيميائية داخل الجسم.',
    domain: 'الكيمياء الحيوية'
  },
  {
    id: 'emb-110',
    english: 'Hyaluronidase',
    arabic: 'الهيالورونيداز',
    definition: 'إنزيم يفرزه الجسيم الطرفي للحيوان المنوي لتفكيك حمض الهيالورونيك واختراق الإكليل المشع.',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-111',
    english: 'Allows',
    arabic: 'يسمح بـ',
    definition: 'يتيح أو يمكّن حدوث العملية الحيوية.',
    domain: 'عام / علمي'
  },
  {
    id: 'emb-112',
    english: 'Penetration',
    arabic: 'اختراق',
    definition: 'عبور ونفاذ الحيوان المنوي عبر طبقات البويضة الواقية.',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-113',
    english: 'Zona',
    arabic: 'المنطقة',
    definition: 'نطاق أو طبقة محيطة ببنية خلوية أو نسيجية.',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-114',
    english: 'Pellucida',
    arabic: 'الشفافة',
    definition: 'غلاف سكري بروتيني شفاف يحيط بالبويضة (المنطقة الشفافة Zona pellucida).',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-115',
    english: 'Membrane',
    arabic: 'الغشاء',
    definition: 'طبقة رقيقة شبه نفاذة تحيط بالخلية أو النواة أو العضو.',
    domain: 'علم الأنسجة'
  },
  {
    id: 'emb-116',
    english: 'Sealed',
    arabic: 'يُغلق',
    definition: 'يُحكم إغلاقه لمنع دخول أي حيوان منوي إضافي بعد الإخصاب (تفاعل المنطقة).',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-117',
    english: 'Prevent',
    arabic: 'منع',
    definition: 'حجب أو إيقاف حدوث تفاعل أو دخول عنصر آخر.',
    domain: 'علم وظائف الأعضاء'
  },
  {
    id: 'emb-118',
    english: 'Entry',
    arabic: 'دخول',
    definition: 'نفاذ أو ولوج إلى داخل الحيز الخلوي.',
    domain: 'عام / علمي'
  },
  {
    id: 'emb-119',
    english: 'Nuclei',
    arabic: 'أنوية',
    definition: 'جمع نواة؛ البنى الخلوية الحاملة للمادة الوراثية في كل من الحيوان المنوي والبويضة.',
    domain: 'علم الأنسجة'
  },
  {
    id: 'emb-120',
    english: 'Cell',
    arabic: 'الخلية',
    definition: 'الوحدة البنيوية والوظيفية الأساسية في الكائنات الحية.',
    domain: 'علم الأنسجة'
  },
  {
    id: 'emb-121',
    english: 'Fuse',
    arabic: 'تندمج',
    definition: 'تتحد وتلتحم النواتان الذكرية والأنثوية لتكوين نواة اللاقحة.',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-122',
    english: 'Contribute',
    arabic: 'تساهم',
    definition: 'تشترك بتقديم نصف العدد الصبغي لتشكيل المجموعة الكاملة.',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-123',
    english: 'Complement',
    arabic: 'مجموعة',
    definition: 'الطاقم الكامل للصبغيات أو منظومة البروتينات المتممة.',
    domain: 'علم الوراثة والخلية'
  },
  {
    id: 'emb-124',
    english: 'Chromosomes',
    arabic: 'الصبغيات',
    definition: 'تراكيب خيطية في النواة تحمل الحمض النووي والجينات الوراثية (46 صبغياً في الإنسان).',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-125',
    english: 'Gametes',
    arabic: 'الأمشاج',
    definition: 'الخلايا التناسلية الذكرية والأنثوية (الحيوان المنوي والبويضة) الحاملة لنصف العدد الصبغي.',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-126',
    english: 'Fertilized',
    arabic: 'المخصبة',
    definition: 'البويضة التي تم تلقيحها واتحاد مادتها الوراثية مع الحيوان المنوي.',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-127',
    english: 'Decidua',
    arabic: 'الساقطة',
    definition: 'بطانة الرحم المتحولة وظيفياً أثناء الحمل والتي تنسلخ بعد الولادة.',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-128',
    english: 'Endometrial',
    arabic: 'بطانة الرحم',
    definition: 'متعلق بالطبقة المخاطية الداخلية المبطنة لجوف الرحم.',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-129',
    english: 'Lining',
    arabic: 'البطانة',
    definition: 'الطبقة الداخلية المغلفة لتجويف عضو ما.',
    domain: 'التشريح'
  },
  {
    id: 'emb-130',
    english: 'Uterus',
    arabic: 'الرحم',
    definition: 'العضو العضلي الأجوف في الحوض الأنثوي المسؤول عن احتضان الجنين ونموه.',
    domain: 'التشريح'
  },
  {
    id: 'emb-131',
    english: 'Pregnancy',
    arabic: 'الحمل',
    definition: 'فترة نمو الجنين وتطوره داخل الرحم من الإخصاب حتى الولادة.',
    domain: 'النساء والتوليد'
  },
  {
    id: 'emb-132',
    english: 'Delivery',
    arabic: 'الولادة',
    definition: 'عملية خروج الجنين والمشيمة والأغشية الجنينية من الرحم.',
    domain: 'النساء والتوليد'
  },
  {
    id: 'emb-133',
    english: 'Shed',
    arabic: 'تنسلخ',
    definition: 'تنفصل وتُطرح خارجياً عند انتهاء الحمل أو الطمث.',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-134',
    english: 'Progesterone',
    arabic: 'بروجستيرون',
    definition: 'هرمون ستيرويدي يهيئ بطانة الرحم لانغراس الجنين ويحافظ على استمرار الحمل.',
    domain: 'الغدد الصماء والتناسل'
  },
  {
    id: 'emb-135',
    english: 'Corpus',
    arabic: 'جسم',
    definition: 'كتلة أو بنية تشريحية محددة.',
    domain: 'التشريح'
  },
  {
    id: 'emb-136',
    english: 'Luteum',
    arabic: 'أصفر',
    definition: 'الجسم الأصفر في المبيض المفرز لهرمون البروجستيرون.',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-137',
    english: 'Placenta',
    arabic: 'المشيمة',
    definition: 'العضو المؤقت الذي يصل الجنين بجدار الرحم لتبادل الغازات والمغذيات وإفراز الهرمونات.',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-138',
    english: 'Maintain',
    arabic: 'يحافظ',
    definition: 'يبقي ويصون استقرار الوظيفة أو البنية النسيجية.',
    domain: 'علم وظائف الأعضاء'
  },
  {
    id: 'emb-139',
    english: 'Reaction',
    arabic: 'تفاعل',
    definition: 'استجابة خلوية أو كيميائية أو مناعية لمحفز معين.',
    domain: 'الكيمياء الحيوية'
  },
  {
    id: 'emb-140',
    english: 'Decidual',
    arabic: 'ساقطي',
    definition: 'متعلق بالساقطة (التحول الإفرازي والوعائي لخلايا بطانة الرحم).',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-141',
    english: 'Developed',
    arabic: 'متطور',
    definition: 'مكتمل النمو والتمايز التشريحي.',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-142',
    english: 'Consists',
    arabic: 'يتكون',
    definition: 'يتألف أو يتركب من أجزاء وطبقات محددة.',
    domain: 'عام / علمي'
  },
  {
    id: 'emb-143',
    english: 'Layers',
    arabic: 'طبقات',
    definition: 'صفائح أو مستويات نسيجية متراكبة.',
    domain: 'علم الأنسجة'
  },
  {
    id: 'emb-144',
    english: 'Called',
    arabic: 'يُسمى',
    definition: 'يُطلق عليه أو يُعرف بالمصطلح العلمي التالي.',
    domain: 'عام / علمي'
  },
  {
    id: 'emb-145',
    english: 'Known',
    arabic: 'معروف',
    definition: 'موصوف ومعتمد في التسمية العلمية.',
    domain: 'عام / علمي'
  },
  {
    id: 'emb-146',
    english: 'Make',
    arabic: 'لتكوين',
    definition: 'تشكيل أو إنتاج المحصلة النهائية.',
    domain: 'عام / علمي'
  },
  {
    id: 'emb-147',
    english: 'Male',
    arabic: 'الذكري',
    definition: 'خاص بالجنس الذكري أو الأمشاج الذكرية.',
    domain: 'علم الأجنة'
  },
  {
    id: 'emb-148',
    english: 'Female',
    arabic: 'الأنثوي',
    definition: 'خاص بالجنس الأنثوي أو الأمشاج الأنثوية.',
    domain: 'علم الأجنة'
  },
  {
    id: 'nur-001',
    english: 'Medical Asepsis',
    arabic: 'التطهير الطبي / منع العدوى',
    definition: 'ممارسات سريرية تهدف إلى تقليل عدد الكائنات الدقيقة ومنع انتقال العدوى بين المرضى والبيئة.',
    domain: 'التمريض ومكافحة العدوى'
  },
  {
    id: 'nur-002',
    english: 'Surgical Asepsis',
    arabic: 'التعقيم الجراحي الكامل',
    definition: 'إجراءات صارمة للقضاء التام على جميع الكائنات الدقيقة والأبواغ من الأدوات والمناطق المعقمة.',
    domain: 'التمريض والجراحة'
  },
  {
    id: 'nur-003',
    english: 'Nursing Considerations',
    arabic: 'الاعتبارات التمريضية',
    definition: 'الاحتياطات والشروط السريرية الواجب مراعاتها قبل وأثناء تقديم الرعاية أو أخذ القياسات الحيوية.',
    domain: 'التمريض'
  },
  {
    id: 'nur-004',
    english: 'Nursing Interventions',
    arabic: 'التدخلات التمريضية',
    definition: 'الخطوات والإجراءات العملية التي ينفذها الممرض لتقديم الرعاية ومراقبة حالة المريض.',
    domain: 'التمريض'
  },
  {
    id: 'nur-005',
    english: 'Tap Water',
    arabic: 'ماء الصنبور',
    definition: 'الماء العادي الجاري المستخدم في الشطف والتنظيف الأولي غير المعقم.',
    domain: 'التمريض'
  },
  {
    id: 'nur-006',
    english: 'Eye Level',
    arabic: 'مستوى العين',
    definition: 'الوضع الأفقي المقابل لمستوى نظر القارئ لضمان قراءة دقيقة لمقياس الحرارة الزئبقي أو السوائل.',
    domain: 'التمريض'
  },
  {
    id: 'nur-007',
    english: 'Oral Temperature',
    arabic: 'درجة الحرارة الفموية',
    definition: 'قياس حرارة الجسم بوضع مقياس الحرارة أسفل اللسان في الجيب تحت اللساني.',
    domain: 'العلامات الحيوية'
  },
  {
    id: 'nur-008',
    english: 'Temperature Taking',
    arabic: 'قياس درجة الحرارة',
    definition: 'إجراء سريري لقياس حرارة الجسم الأساسية عبر الفم أو الإبط أو الأذن أو المستقيم.',
    domain: 'العلامات الحيوية'
  }
];

