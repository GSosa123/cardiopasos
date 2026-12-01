const N = (o)=>normFig(o);
const TOF = {vsd:.8,ps:.75,ov:1,rvh:1};
const BUILT = [
 {id:"normal", icon:"🫀", model:"heart", title:"El corazón normal", subtitle:"Circulación y presiones de referencia", cover:5, steps:[
  {title:"Las cuatro cámaras", text:"El corazón tiene dos aurículas que reciben la sangre y dos ventrículos que la impulsan. El tabique separa el lado derecho, con sangre venosa, del izquierdo, con sangre oxigenada.", facts:[["FC lactante","100–160 lpm"],["FC escolar","70–120 lpm"],["Grosor pared VI vs VD","≈ 2–3 : 1 después del 1er mes"]], fig:N({labels:1,flow:0,cut:0})},
  {title:"Retorno venoso", text:"La sangre pobre en oxígeno llega por las venas cavas a la aurícula derecha. Su saturación ronda el 70 %.", facts:[["SatO₂ venosa mixta","≈ 65–75 %"],["Presión AD","2–6 mmHg"]], fig:N({focus:["svc","ivc","ra"]})},
  {title:"Hacia los pulmones", text:"La aurícula derecha pasa la sangre al ventrículo derecho por la tricúspide. El VD la impulsa a la arteria pulmonar con baja presión.", facts:[["Presión VD","≈ 25/4 mmHg"],["Presión AP","≈ 25/10 mmHg"]], fig:N({focus:["tv","rv","rvot","pa"]})},
  {title:"Vuelve oxigenada", text:"En los pulmones la sangre capta oxígeno y regresa por las venas pulmonares a la aurícula izquierda. Llega con cerca de 98 % de saturación.", facts:[["SatO₂ venas pulmonares","≈ 97–99 %"],["Presión AI","4–8 mmHg"]], fig:N({focus:["pv","la","mv"]})},
  {title:"Al cuerpo", text:"El ventrículo izquierdo, de pared más gruesa, eyecta hacia la aorta con presión sistémica. En un escolar la sistólica ronda los 100 mmHg.", facts:[["Presión VI","≈ 100/8 mmHg"],["Presión aórtica","≈ 100/60 mmHg"]], fig:N({focus:["lv","ao"]})},
  {title:"Dos circuitos en serie", text:"La circulación pulmonar y la sistémica van en serie, así que el flujo pulmonar iguala al sistémico (Qp:Qs = 1). Cualquier comunicación entre ambos lados rompe ese equilibrio.", facts:[["Qp:Qs","1,0"],["Resistencia pulmonar","≈ 1/10 de la sistémica"]], fig:N({labels:1})}
 ]},
 {id:"civ", icon:"🔴", model:"heart", title:"Comunicación interventricular", subtitle:"Cortocircuito izquierda → derecha", cover:3, steps:[
  {title:"Punto de partida", text:"Partimos de un corazón normal: el VD trabaja a baja presión y el VI a presión sistémica. Fíjate en la saturación del VD, cerca de 70 %.", facts:[["P VD / P VI","25 / 100 mmHg"]], fig:N({labels:1})},
  {title:"Aparece el defecto", text:"La CIV es un orificio en el tabique interventricular. Es la cardiopatía congénita más frecuente.", facts:[["Frecuencia","≈ 20–30 % de las cardiopatías congénitas"],["Tipo más común","Perimembranosa (≈ 70–80 %)"]], fig:N({vsd:.8,flow:0,focus:["vsd","septum"]})},
  {title:"Cortocircuito izquierda → derecha", text:"Como la presión del VI supera a la del VD, sangre oxigenada cruza al lado derecho. La saturación del VD sube: es el salto oximétrico.", facts:[["Salto oximétrico","≥ 5–7 % entre AD y VD"],["Soplo","Holosistólico, borde paraesternal izq. bajo"]], fig:N({vsd:.8,focus:["vsd","rv"]})},
  {title:"Hiperflujo pulmonar", text:"Los pulmones reciben más sangre que el cuerpo. Esa sangre extra vuelve a la AI y al VI, que se sobrecargan y dilatan.", facts:[["CIV significativa","Qp:Qs > 1,5–2"],["Sobrecarga","Volumen de AI y VI"]], fig:N({vsd:.8,focus:["pa","la","lv"],labels:1})},
  {title:"Clínica", text:"Las CIV grandes dan insuficiencia cardíaca a las pocas semanas, cuando cae la resistencia pulmonar. Sin tratamiento, el hiperflujo puede causar hipertensión pulmonar irreversible.", facts:[["Signos","Taquipnea, sudoración al comer, mal incremento de peso"],["Complicación tardía","Síndrome de Eisenmenger"]], fig:N({vsd:.8,focus:["pa"]})},
  {title:"Cierre con parche", text:"Muchas CIV pequeñas cierran solas. Las grandes se cierran con un parche quirúrgico, o con dispositivo en casos seleccionados, y el flujo vuelve a la normalidad.", facts:[["Edad habitual de cirugía","3–6 meses si hay IC refractaria"],["Cierre espontáneo","Frecuente en CIV musculares pequeñas"]], fig:N({vsd:.8,patch:1,focus:["patch"]})}
 ]},
 {id:"fallot", icon:"💙", model:"heart", title:"Tetralogía de Fallot", subtitle:"Cuatro alteraciones, una cianosis", cover:5, steps:[
  {title:"Las cuatro alteraciones", text:"La tetralogía combina estenosis pulmonar, CIV, aorta cabalgante e hipertrofia del VD. Todas nacen de un desplazamiento anterior del tabique infundibular.", facts:[["Frecuencia","≈ 7–10 % de las cardiopatías congénitas"],["Cianótica más frecuente","Después del período neonatal"]], fig:N({...TOF,flow:0,focus:["rvot","vsd","ao","rvh"]})},
  {title:"1 · Estenosis pulmonar", text:"El tracto de salida del VD se estrecha. Al ventrículo derecho le cuesta más vaciarse hacia la arteria pulmonar.", facts:[["Nivel","Infundibular y/o valvular"],["Soplo","Eyectivo, borde paraesternal izq. alto"]], fig:N({ps:.75,flow:0,focus:["rvot"]})},
  {title:"2 · CIV", text:"Se suma una CIV grande, no restrictiva, que iguala las presiones de ambos ventrículos.", facts:[["Tipo","Por mal alineamiento, subaórtica"]], fig:N({ps:.75,vsd:.8,flow:0,focus:["vsd"]})},
  {title:"3 · Aorta cabalgante", text:"La aorta se desplaza y queda montada sobre la CIV, así que recibe sangre de ambos ventrículos.", facts:[["Cabalgamiento típico","< 50 % sobre el VD"]], fig:N({ps:.75,vsd:.8,ov:1,flow:0,focus:["ao"]})},
  {title:"4 · Hipertrofia del VD", text:"El VD trabaja contra presión sistémica y engrosa su pared. En la radiografía da la silueta de corazón en bota.", facts:[["ECG","Desviación del eje a la derecha, HVD"],["Rx","Corazón en bota, flujo pulmonar disminuido"]], fig:N({...TOF,flow:0,focus:["rvh"]})},
  {title:"Cortocircuito derecha → izquierda", text:"Con la salida pulmonar obstruida, parte de la sangre venosa cruza la CIV hacia la aorta. Resultado: cianosis con saturaciones de 75–85 %.", facts:[["SatO₂ típica","≈ 75–85 %"],["Grado de cianosis","Depende de la estenosis pulmonar"]], fig:N({...TOF,focus:["vsd","ao"],labels:1})},
  {title:"Crisis hipoxémica", text:"El llanto o la deshidratación aumentan el espasmo infundibular y el cortocircuito, y la saturación cae bruscamente. Se maneja con posición rodillas-pecho, oxígeno, morfina, volumen y fenilefrina.", facts:[["Pico de edad","2–4 meses"],["Por qué sirve rodillas-pecho","Sube la resistencia sistémica"]], fig:N({...TOF,ps:1,spell:1,focus:["rvot"]})},
  {title:"Corrección completa", text:"Se cierra la CIV con un parche que dirige el VI a la aorta y se amplía el tracto de salida del VD. La saturación se normaliza.", facts:[["Edad habitual","3–12 meses"],["Seguimiento","Insuficiencia pulmonar a largo plazo"]], fig:N({vsd:.8,ov:1,rvh:.6,ps:.1,patch:1,focus:["patch","rvot"]})}
 ]},
 {id:"coa", icon:"🟠", model:"heart", title:"Coartación de aorta", subtitle:"Un estrechamiento en el istmo", cover:2, steps:[
  {title:"La aorta normal", text:"La aorta sale del VI, forma el arco y baja por detrás del corazón. El istmo es el tramo justo después de la subclavia izquierda.", facts:[["Frecuencia","≈ 5–8 % de las cardiopatías congénitas"]], fig:N({labels:0,cut:0,focus:["ao"]})},
  {title:"Aparece el estrechamiento", text:"En la coartación el istmo se estrecha como si lo apretaran con un cinturón. Al VI le cuesta más empujar la sangre.", facts:[["Ubicación típica","Yuxtaductal, frente al ductus"],["Asociación","Válvula aórtica bicúspide ≈ 50–60 %"]], fig:N({coa:.85,cut:0,focus:["coa"]})},
  {title:"Gradiente de presión", text:"Antes de la estrechez la presión sube y después baja. Por eso los brazos tienen más presión que las piernas.", facts:[["Signo clásico","Pulsos femorales débiles o ausentes"],["Diferencia brazo–pierna","> 20 mmHg sugiere CoA"]], fig:N({coa:.85,focus:["coa","lv"]})},
  {title:"Recién nacido grave", text:"Si la coartación es crítica, la circulación de las piernas depende del ductus. Cuando el ductus se cierra aparece shock.", facts:[["Tratamiento inicial","Prostaglandina E1"],["Tamizaje","Oximetría pre y posductal"]], fig:N({coa:1,pda:.6,focus:["pda","coa"]})},
  {title:"Reparación", text:"Se reseca el segmento estrecho y se unen los extremos, o se dilata con balón y stent en niños mayores.", facts:[["Cirugía neonatal","Resección y anastomosis término-terminal"],["Seguimiento","Recoartación e hipertensión arterial"]], fig:N({coa:0,focus:["ao"]})}
 ]},
 {id:"dap", icon:"🟣", model:"heart", title:"Ductus arterioso persistente", subtitle:"Un puente que no se cerró", cover:2, steps:[
  {title:"El ductus fetal", text:"En el feto, el ductus une la arteria pulmonar con la aorta para saltarse los pulmones. Normalmente se cierra en los primeros días de vida.", facts:[["Cierre funcional","24–72 h de vida"]], fig:N({pda:.7,flow:0,cut:0,focus:["pda"]})},
  {title:"No se cierra", text:"Si el ductus sigue abierto, la sangre de la aorta, con más presión, pasa a la arteria pulmonar.", facts:[["Factor de riesgo","Prematuridad"],["Soplo","Continuo, en maquinaria, infraclavicular izq."]], fig:N({pda:.8,focus:["pda","ao","pa"]})},
  {title:"Más sangre a los pulmones", text:"Los pulmones reciben flujo extra y la AI y el VI se sobrecargan, igual que en una CIV.", facts:[["Pulsos","Saltones, presión diferencial amplia"]], fig:N({pda:.8,labels:1})},
  {title:"Cierre", text:"En prematuros se intenta cierre con ibuprofeno o paracetamol. Si no resulta, se cierra con dispositivo por cateterismo o con cirugía.", facts:[["Cierre percutáneo","Dispositivo o coil"]], fig:N({pda:0,focus:["ao","pa"]})}
 ]},
 {id:"pulmones", icon:"🫁", model:"pulmones", title:"Pulmones y vía aérea", subtitle:"Del aire de la tráquea a los bronquios", cover:1, steps:[
  {title:"Los dos pulmones", text:"Tenemos dos pulmones dentro del tórax. El derecho es un poco más grande, con tres lóbulos; el izquierdo tiene dos, para dejar espacio al corazón.", facts:[["Lóbulos","Derecho 3 · Izquierdo 2"]], fig:{cut:0,labels:0,focus:["pd","pi"]}},
  {title:"La tráquea", text:"El aire entra por la tráquea, un tubo con anillos de cartílago que lo mantienen abierto.", facts:[["Anillos","16–20 en forma de C"]], fig:{cut:0,focus:["tra"]}},
  {title:"Se divide en dos", text:"La tráquea se divide en los bronquios principales. El derecho es más corto, ancho y vertical: por eso los cuerpos extraños suelen ir a la derecha.", facts:[["Carina","Nivel T4–T5"]], fig:{cut:0,focus:["bpd","bpi"]}},
  {title:"Por dentro", text:"Al cortar el pulmón vemos cómo los bronquios se siguen dividiendo, como las ramas de un árbol, hasta llegar a los alvéolos.", facts:[["Generaciones","≈ 23 divisiones"],["Alvéolos","≈ 300–480 millones (adulto)"]], fig:{cut:1,labels:1}}
 ]},
 {id:"rinon", icon:"🫘", model:"rinon", title:"El riñón", subtitle:"El filtro de la sangre", cover:2, steps:[
  {title:"Forma de poroto", text:"El riñón tiene forma de poroto. Por su lado cóncavo, el hilio, entran y salen los vasos y el uréter.", facts:[["Tamaño adulto","≈ 10–12 cm"]], fig:{cut:0,focus:["cor"]}},
  {title:"Vasos renales", text:"La arteria renal trae sangre para filtrar y la vena renal la devuelve limpia. Los riñones reciben cerca de un quinto del gasto cardíaco.", facts:[["Flujo renal","≈ 20 % del gasto cardíaco"]], fig:{cut:0,focus:["art","ven"]}},
  {title:"Por dentro", text:"Al cortarlo vemos la corteza por fuera y los cálices que recogen la orina hacia la pelvis renal.", facts:[["Nefronas","≈ 1 millón por riñón"]], fig:{cut:1,labels:1}},
  {title:"Salida de la orina", text:"La orina baja por el uréter hasta la vejiga.", facts:[], fig:{cut:1,focus:["pel","ure"]}}
 ]},
 {id:"cerebro", icon:"🧠", model:"cerebro", title:"El cerebro", subtitle:"Hemisferios, cerebelo y ventrículos", cover:2, steps:[
  {title:"Dos hemisferios", text:"El cerebro tiene dos hemisferios con pliegues, las circunvoluciones, que aumentan su superficie.", facts:[], fig:{cut:0,focus:["hd","hi"]}},
  {title:"Cerebelo y tronco", text:"Atrás y abajo está el cerebelo, que coordina el movimiento. El tronco une el cerebro con la médula.", facts:[], fig:{cut:0,focus:["cer","tro"]}},
  {title:"Ventrículos", text:"Al cortarlo vemos los ventrículos, cavidades con líquido cefalorraquídeo que amortigua y nutre.", facts:[["LCR","Se renueva 3–4 veces al día"]], fig:{cut:1,focus:["vl","vl2"]}},
  {title:"Vista completa", text:"Todas las partes juntas.", facts:[], fig:{cut:1,labels:1}}
 ]},
 {id:"ojo", icon:"👁️", model:"ojo", title:"El ojo", subtitle:"Cómo entra la luz", cover:2, steps:[
  {title:"El globo ocular", text:"El ojo es una esfera cubierta por la esclera, la parte blanca. Por detrás sale el nervio óptico.", facts:[["Diámetro","≈ 24 mm (adulto)"]], fig:{cut:0,focus:["esc","nop"]}},
  {title:"Córnea e iris", text:"La luz entra por la córnea transparente y pasa por la pupila, el agujero del iris.", facts:[], fig:{cut:0,focus:["cor","iris"]}},
  {title:"Por dentro", text:"El cristalino enfoca la luz sobre la retina, al fondo del ojo, que la convierte en señales para el cerebro.", facts:[["Rojo pupilar","Tamizaje en el recién nacido"]], fig:{cut:1,labels:1}}
 ]}
];
