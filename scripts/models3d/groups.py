import re, json, sys
names={l.split('\t')[0]:l.split('\t')[1].strip() for l in open('parts.txt') if l.startswith('FMA')}
stl=set(open('stl.txt').read().split())
# key: (regex on name without side, colour, paired)  paired -> keys get R/L suffix
BONE=[0.89,0.85,0.76]
S={
'skeleton':[
 ('skull',r'^(frontal bone|occipital bone|sphenoid bone|temporal bone|ethmoid|parietal bone|zygomatic bone|lacrimal bone|nasal bone|maxilla|palatine bone|inferior nasal concha|vomer)$',BONE,0),
 ('mandible',r'^mandible$',BONE,0),('teeth',r'tooth$',[0.95,0.94,0.9],0),('hyoid',r'^hyoid bone$',BONE,0),
 ('cervical',r'cervical vertebra$|^atlas$|^axis$',BONE,0),('thoracicV',r'^\w+ thoracic vertebra$',BONE,0),('lumbar',r'^\w+ lumbar vertebra$',BONE,0),
 ('sacrum',r'^sacrum$',BONE,0),('discs',r'^intervertebral disk',[0.62,0.72,0.8],0),('ribs',r'^\w+ rib$',BONE,0),('costal',r'costal cartilage$',[0.62,0.72,0.8],0),
 ('sternum',r'^(body of sternum|manubrium|xiphoid process)$',BONE,0),('clavicle',r'^clavicle$',BONE,0),('scapula',r'^scapula$',BONE,0),
 ('humerus',r'^humerus$',BONE,0),('radius',r'^radius$',BONE,0),('ulna',r'^ulna$',BONE,0),
 ('carpals',r'^(scaphoid|lunate|triquetral|pisiform|trapezium|trapezoid|capitate|hamate)$',BONE,0),('metacarpals',r'metacarpal bone$',BONE,0),
 ('handPhalanges',r'phalanx of .*(finger|thumb)$',BONE,0),('hip',r'^hip bone$',BONE,0),('femur',r'^femur$',BONE,0),('patella',r'^patella$',BONE,0),
 ('tibia',r'^tibia$',BONE,0),('fibula',r'^fibula$',BONE,0),('tarsals',r'^(calcaneus|talus|navicular bone of foot|cuboid bone|\w+ cuneiform bone)$',BONE,0),
 ('metatarsals',r'metatarsal bone$',BONE,0),('footPhalanges',r'phalanx of .*toe$|^sesamoid bone of foot$',BONE,0)],
'muscles':[
 ('temporalis',r'^temporalis$',0,0),('masseter',r'part of masseter$',0,0),('sternocleidomastoid',r'^sternocleidomastoid$',0,0),
 ('trapezius',r'part of trapezius$',0,0),('deltoid',r'part of deltoid$',0,0),('pectoralisMajor',r'part of pectoralis major$',0,0),
 ('serratusAnterior',r'^serratus anterior$',0,0),('latissimus',r'^latissimus dorsi$',0,0),('rectusAbdominis',r'^rectus abdominis$',0,0),
 ('externalOblique',r'^external oblique$',0,0),('biceps',r'head of biceps brachii$',0,0),('triceps',r'head of triceps brachii$',0,0),
 ('brachialis',r'^brachialis$',0,0),('brachioradialis',r'^brachioradialis$',0,0),
 ('forearmFlexors',r'^(flexor carpi radialis|palmaris longus|\w+ head of flexor carpi ulnaris|\w+ head of pronator teres|\w+ head of flexor digitorum superficialis)$',0,0),
 ('forearmExtensors',r'^(extensor carpi radialis (longus|brevis)|extensor digitorum|extensor digiti minimi|extensor carpi ulnaris|abductor pollicis longus|extensor pollicis (longus|brevis))$',0,0),
 ('gluteusMaximus',r'^gluteus maximus$',0,0),('gluteusMedius',r'^gluteus medius$',0,0),('tensorFasciaeLatae',r'^tensor fasciae latae$',0,0),
 ('sartorius',r'^sartorius$',0,0),('quadriceps',r'^(rectus femoris|vastus (lateralis|medialis|intermedius))$',0,0),
 ('adductors',r'^(adductor (longus|brevis|magnus)|gracilis|pectineus)$',0,0),('hamstrings',r'^(\w+ head of biceps femoris|semitendinosus|semimembranosus)$',0,0),
 ('gastrocnemius',r'head of gastrocnemius$',0,0),('soleus',r'^soleus$',0,0),('tibialisAnterior',r'^tibialis anterior$',0,0),
 ('fibularis',r'^fibularis (longus|brevis)$',0,0),('diaphragm',r'^diaphragm$',[0.72,0.36,0.33],0)],
'brain':[
 ('precentral',r'^precentral gyrus$',[0.86,0.66,0.62],0),('postcentral',r'^postcentral gyrus$',[0.62,0.76,0.86],0),
 ('frontalGyri',r'^(superior|middle) frontal gyrus$',[0.9,0.78,0.7],0),('temporalGyri',r'superior temporal gyrus$|^(middle|inferior) temporal gyrus$',[0.78,0.86,0.68],0),
 ('parietalGyri',r'^(angular|supramarginal) gyrus$',[0.7,0.78,0.9],0),('occipital',r'^occipital lobe$',[0.86,0.74,0.88],0),
 ('insula',r'^(insula|accessory short gyrus)$',[0.95,0.83,0.6],0),('cingulate',r'^cingulate gyrus$',[0.9,0.7,0.8],0),
 ('fusiform',r'^(fusiform|parahippocampal) gyrus$',[0.8,0.82,0.72],0),('corpusCallosum',r'^corpus callosum$',[0.95,0.95,0.9],0),
 ('ventricles',r'(lateral|third|fourth) ventricle$|^cerebral aqueduct$',[0.45,0.7,0.95],0),('caudate',r'^caudate nucleus$',[0.75,0.6,0.85],0),
 ('lentiform',r'^(putamen|globus pallidus)$',[0.6,0.5,0.85],0),('thalamus',r'^thalamus$',[0.95,0.6,0.5],0),('hypothalamus',r'^(hypothalamus, nsn|mammillary body)$',[0.95,0.75,0.4],0),
 ('hippocampus',r'^hippocampus$',[0.4,0.8,0.7],0),('amygdala',r'^amygdala$',[0.9,0.45,0.45],0),('fornix',r'fornix of forebrain$',[0.9,0.9,0.8],0),
 ('midbrain',r'^(midbrain, nsn|peduncle of midbrain|(superior|inferior) colliculus)$',[0.85,0.7,0.6],0),('pons',r'^pons$',[0.8,0.65,0.55],0),
 ('medulla',r'^medulla oblongata$',[0.75,0.6,0.5],0),('cerebellum',r'^cerebellum$',[0.88,0.68,0.6],0),('pituitary',r'^pituitary gland$',[0.95,0.55,0.6],0),
 ('pineal',r'^pineal body$',[0.95,0.8,0.5],0),('optic',r'^(optic nerve|optic chiasm|optic tract)$',[0.95,0.9,0.55],0)],
'thorax':[
 ('heart',r'^wall of heart$',[0.72,0.2,0.2],0),('coronaries',r'coronary artery|cardiac vein$|^coronary sinus$|veins of ventricle$',[0.9,0.35,0.3],0),
 ('upperLobeR',None,[0.93,0.66,0.66],0),('middleLobeR',r'^middle lobe of lung$',[0.9,0.6,0.62],0),('lowerLobeR',None,[0.88,0.58,0.6],0),
 ('upperLobeL',None,[0.93,0.66,0.66],0),('lowerLobeL',None,[0.88,0.58,0.6],0),
 ('trachea',r'^trachea$',[0.85,0.82,0.75],0),('bronchi',r'^bronchus$',[0.85,0.82,0.75],0),('aorta',r'^(ascending aorta|arch of aorta|descending aorta)$',[0.85,0.2,0.2],0),
 ('pulmonaryArtery',r'^pulmonary artery$',[0.3,0.45,0.85],0),('pulmonaryVeins',r'^pulmonary vein$',[0.85,0.3,0.35],0),
 ('svc',r'^superior vena cava$',[0.3,0.4,0.8],0),('ivc',r'^inferior vena cava$',[0.3,0.4,0.8],0),('esophagus',r'^esophagus$',[0.85,0.6,0.5],0),
 ('diaphragm',r'^diaphragm$',[0.72,0.36,0.33],0)],
'abdomen':[
 ('liver',r'^liver$',[0.55,0.22,0.18],0),('gallbladder',r'^gallbladder$',[0.35,0.6,0.3],0),('stomach',r'^stomach$',[0.88,0.6,0.55],0),
 ('spleen',r'^spleen$',[0.5,0.2,0.3],0),('pancreas',r'^(pancreas, nsn|pancreatic duct)$',[0.95,0.8,0.55],0),('duodenum',r'^duodenum$',[0.9,0.68,0.55],0),
 ('jejunum',r'^jejunum$',[0.92,0.65,0.6],0),('ileum',r'^ileum$',[0.9,0.62,0.58],0),('colon',r'^(colon, nsn|\w+ taenia)$',[0.8,0.55,0.45],0),
 ('appendix',r'^appendix$',[0.85,0.55,0.45],0),('rectum',r'^rectum$',[0.78,0.5,0.42],0),('kidneyR',None,[0.6,0.25,0.22],0),('kidneyL',None,[0.6,0.25,0.22],0),
 ('adrenals',r'^adrenal gland$',[0.95,0.75,0.35],0),('ureters',r'^ureter$',[0.9,0.8,0.6],0),('bladder',r'^urinary bladder$',[0.9,0.75,0.65],0)],
}
EXACT={'upperLobeR':'upper lobe of right lung','lowerLobeR':'lower lobe of right lung','upperLobeL':'upper lobe of left lung','lowerLobeL':'lower lobe of left lung','kidneyR':'right kidney','kidneyL':'left kidney'}
MUSCLE=[0.72,0.3,0.28]
out={}
for sysn,groups in S.items():
  cfg={}
  for key,rx,col,_ in groups:
    if rx is None: ids=[k for k in stl if names.get(k)==EXACT[key]]
    else: ids=[k for k in stl if re.search(rx, re.sub(r'\b(left|right)\b ?','',names.get(k,'')))]
    cfg[key]={'ids':sorted(ids),'color':col if col else MUSCLE}
    if not ids: print('EMPTY',sysn,key)
  out[sysn]=cfg
  print(sysn, len(cfg),'groups', sum(len(v['ids']) for v in cfg.values()),'files')
json.dump(out,open('systems.json','w'),indent=0)
open('download.txt','w').write('\n'.join(sorted({i for c in out.values() for g in c.values() for i in g['ids']})))
