import type { ByLang } from '../../../i18n/lang'

export function copy(pt: string, en: string, fr: string, es: string): ByLang {
  return { pt, en, fr, es }
}

interface Milestone {
  date: string
  opponent: string
  title: ByLang
  story: ByLang
}

export const careerMilestones: Partial<Record<string, Milestone[]>> = {
  'charles oliveira': [
    {
      date: '2010-08-01', opponent: 'Darren Elkins',
      title: copy('Estreia e primeiros anos', 'Debut and early UFC fights', 'Les débuts à l’UFC', 'Debut y primeros años'),
      story: copy(
        'Charles Oliveira estreou no UFC em 2010 com uma chave de braço sobre Darren Elkins no primeiro round. Alternou entre os pesos leve e pena antes de firmar carreira no peso leve.',
        'Charles Oliveira made his UFC debut in 2010 and submitted Darren Elkins with a first-round armbar. He fought at lightweight and featherweight before settling at lightweight.',
        'Charles Oliveira a fait ses débuts à l’UFC en 2010 en soumettant Darren Elkins sur une clé de bras au premier round. Il a combattu chez les légers et les plumes avant de s’installer chez les légers.',
        'Charles Oliveira debutó en la UFC en 2010 y sometió a Darren Elkins con una palanca de brazo en el primer asalto. Peleó en peso ligero y pluma antes de establecerse en el ligero.',
      ),
    },
    {
      date: '2021-05-15', opponent: 'Michael Chandler',
      title: copy('O cinturão dos leves', 'The lightweight title', 'Le titre des poids légers', 'El título del peso ligero'),
      story: copy(
        'No UFC 262, Oliveira nocauteou Michael Chandler no segundo round e conquistou o cinturão vago dos leves. Na primeira defesa, finalizou Dustin Poirier.',
        'At UFC 262, Oliveira stopped Michael Chandler in the second round to win the vacant lightweight title. He submitted Dustin Poirier in his first defense.',
        'À l’UFC 262, Oliveira a battu Michael Chandler par TKO au deuxième round pour remporter le titre vacant des légers. Il a soumis Dustin Poirier lors de sa première défense.',
        'En UFC 262, Oliveira noqueó a Michael Chandler en el segundo asalto y ganó el título vacante del peso ligero. En su primera defensa sometió a Dustin Poirier.',
      ),
    },
    {
      date: '2026-03-07', opponent: 'Max Holloway',
      title: copy('Disputas pelo BMF', 'BMF title fights', 'Combats pour le titre BMF', 'Peleas por el cinturón BMF'),
      story: copy(
        'Oliveira conquistou o BMF ao vencer Max Holloway por decisão unânime no UFC 326, mais de dez anos depois do primeiro encontro entre os dois.',
        'Oliveira won the BMF belt by unanimous decision over Max Holloway at UFC 326, more than a decade after their first meeting.',
        'Oliveira a remporté la ceinture BMF en battant Max Holloway par décision unanime à l’UFC 326, plus de dix ans après leur premier combat.',
        'Oliveira ganó el cinturón BMF por decisión unánime ante Max Holloway en UFC 326, más de diez años después de su primer combate.',
      ),
    },
  ],
  'khabib nurmagomedov': [{
    date: '2018-04-07', opponent: 'Al Iaquinta',
    title: copy('Campeão invicto dos leves', 'Unbeaten lightweight champion', 'Champion invaincu des légers', 'Campeón invicto del peso ligero'),
    story: copy(
      'Khabib ganhou o cinturão vago contra Al Iaquinta no UFC 223. Defendeu o título contra Conor McGregor, Dustin Poirier e Justin Gaethje e se aposentou com 29 vitórias em 29 lutas profissionais.',
      'Khabib won the vacant belt against Al Iaquinta at UFC 223. He defended it against Conor McGregor, Dustin Poirier and Justin Gaethje, then retired at 29–0.',
      'Khabib a remporté le titre vacant contre Al Iaquinta à l’UFC 223. Il l’a défendu contre Conor McGregor, Dustin Poirier et Justin Gaethje, puis a pris sa retraite avec 29 victoires en 29 combats professionnels.',
      'Khabib ganó el título vacante ante Al Iaquinta en UFC 223. Lo defendió contra Conor McGregor, Dustin Poirier y Justin Gaethje y se retiró con 29 victorias en 29 peleas profesionales.',
    ),
  }],
  'georges st pierre': [{
    date: '2008-04-19', opponent: 'Matt Serra',
    title: copy('A revanche contra Matt Serra', 'The Matt Serra rematch', 'La revanche contre Matt Serra', 'La revancha contra Matt Serra'),
    story: copy(
      'Georges St-Pierre perdeu o cinturão dos meio-médios para Matt Serra em 2007. Recuperou o título na revanche em Montreal, no UFC 83, e fez nove defesas consecutivas.',
      'Georges St-Pierre lost the welterweight belt to Matt Serra in 2007. He took it back in their Montreal rematch at UFC 83 and made nine consecutive defenses.',
      'Georges St-Pierre a perdu le titre des mi-moyens face à Matt Serra en 2007. Il l’a repris à Montréal lors de leur revanche à l’UFC 83, puis l’a défendu neuf fois de suite.',
      'Georges St-Pierre perdió el cinturón wélter ante Matt Serra en 2007. Lo recuperó en la revancha de Montreal, en UFC 83, y logró nueve defensas consecutivas.',
    ),
  }],
  'anderson silva': [{
    date: '2006-10-14', opponent: 'Rich Franklin',
    title: copy('O reinado no peso médio', 'The middleweight reign', 'Le règne chez les poids moyens', 'El reinado en el peso medio'),
    story: copy(
      'Anderson Silva tomou o cinturão dos médios de Rich Franklin no UFC 64. Foram dez defesas seguidas, incluindo a finalização sobre Chael Sonnen no quinto round do UFC 117.',
      'Anderson Silva took the middleweight belt from Rich Franklin at UFC 64. He made ten consecutive defenses, including a fifth-round submission of Chael Sonnen at UFC 117.',
      'Anderson Silva a pris la ceinture des moyens à Rich Franklin à l’UFC 64. Il l’a défendue dix fois de suite, notamment en soumettant Chael Sonnen au cinquième round à l’UFC 117.',
      'Anderson Silva le arrebató el cinturón del peso medio a Rich Franklin en UFC 64. Encadenó diez defensas, entre ellas la sumisión de Chael Sonnen en el quinto asalto de UFC 117.',
    ),
  }],
  'amanda nunes': [{
    date: '2018-12-29', opponent: 'Cristiane Justino',
    title: copy('Campeã em duas categorias', 'A two-division champion', 'Championne dans deux catégories', 'Campeona en dos categorías'),
    story: copy(
      'Amanda Nunes já era campeã dos galos quando nocauteou Cris Cyborg no UFC 232. Com o cinturão dos penas, tornou-se a primeira mulher a deter dois títulos do UFC ao mesmo tempo.',
      'Amanda Nunes already held the bantamweight belt when she knocked out Cris Cyborg at UFC 232. The featherweight title made her the first woman to hold two UFC belts at once.',
      'Amanda Nunes détenait déjà le titre des coqs lorsqu’elle a mis Cris Cyborg KO à l’UFC 232. Avec la ceinture des plumes, elle est devenue la première femme à détenir deux titres de l’UFC en même temps.',
      'Amanda Nunes ya era campeona del peso gallo cuando noqueó a Cris Cyborg en UFC 232. El título del peso pluma la convirtió en la primera mujer en tener dos cinturones de la UFC a la vez.',
    ),
  }],
  'jon jones': [{
    date: '2011-03-19', opponent: 'Mauricio Rua',
    title: copy('O título dos meio-pesados', 'The light heavyweight title', 'Le titre des mi-lourds', 'El título del peso semipesado'),
    story: copy(
      'Jon Jones venceu Maurício “Shogun” Rua no UFC 128 e, aos 23 anos, tornou-se o campeão mais jovem da história do UFC. Na primeira defesa, finalizou Quinton “Rampage” Jackson.',
      'Jon Jones beat Maurício “Shogun” Rua at UFC 128 to become the youngest UFC champion at 23. He submitted Quinton “Rampage” Jackson in his first defense.',
      'Jon Jones a battu Maurício « Shogun » Rua à l’UFC 128 et est devenu, à 23 ans, le plus jeune champion de l’histoire de l’UFC. Il a soumis Quinton « Rampage » Jackson lors de sa première défense.',
      'Jon Jones venció a Maurício «Shogun» Rua en UFC 128 y, con 23 años, se convirtió en el campeón más joven de la UFC. En su primera defensa sometió a Quinton «Rampage» Jackson.',
    ),
  }],
  'demetrious johnson': [{
    date: '2012-09-22', opponent: 'Joseph Benavidez',
    title: copy('O primeiro campeão dos moscas', 'The first flyweight champion', 'Le premier champion des poids mouches', 'El primer campeón del peso mosca'),
    story: copy(
      'Demetrious Johnson venceu Joseph Benavidez por decisão dividida para conquistar o primeiro cinturão dos moscas do UFC. Defendeu o título 11 vezes consecutivas.',
      'Demetrious Johnson beat Joseph Benavidez by split decision to win the inaugural UFC flyweight title. He defended the belt 11 times in a row.',
      'Demetrious Johnson a battu Joseph Benavidez par décision partagée pour devenir le premier champion des mouches de l’UFC. Il a défendu sa ceinture onze fois de suite.',
      'Demetrious Johnson venció a Joseph Benavidez por decisión dividida para ganar el primer título del peso mosca de la UFC. Lo defendió once veces seguidas.',
    ),
  }],
  'alexander volkanovski': [{
    date: '2019-12-14', opponent: 'Max Holloway',
    title: copy('Três vitórias sobre Holloway', 'Three wins over Holloway', 'Trois victoires contre Holloway', 'Tres victorias sobre Holloway'),
    story: copy(
      'Alexander Volkanovski ganhou o cinturão dos penas contra Max Holloway no UFC 245. Voltou a vencer o havaiano nas duas revanches, nos UFCs 251 e 276.',
      'Alexander Volkanovski won the featherweight belt from Max Holloway at UFC 245. He beat Holloway again in their two rematches, at UFC 251 and UFC 276.',
      'Alexander Volkanovski a pris la ceinture des plumes à Max Holloway à l’UFC 245. Il a de nouveau battu Holloway lors de leurs deux revanches, à l’UFC 251 puis à l’UFC 276.',
      'Alexander Volkanovski le ganó el cinturón del peso pluma a Max Holloway en UFC 245. Volvió a vencerlo en las dos revanchas, en UFC 251 y UFC 276.',
    ),
  }],
  'islam makhachev': [{
    date: '2022-10-22', opponent: 'Charles Oliveira',
    title: copy('A conquista do cinturão dos leves', 'Winning the lightweight belt', 'La conquête du titre des légers', 'La conquista del cinturón ligero'),
    story: copy(
      'Islam Makhachev finalizou Charles Oliveira no segundo round do UFC 280 e conquistou o cinturão vago dos leves. Em seguida, defendeu o título duas vezes contra Alexander Volkanovski.',
      'Islam Makhachev submitted Charles Oliveira in the second round at UFC 280 to win the vacant lightweight belt. He then defended it twice against Alexander Volkanovski.',
      'Islam Makhachev a soumis Charles Oliveira au deuxième round à l’UFC 280 pour remporter le titre vacant des légers. Il l’a ensuite défendu deux fois contre Alexander Volkanovski.',
      'Islam Makhachev sometió a Charles Oliveira en el segundo asalto de UFC 280 y ganó el título vacante del peso ligero. Después lo defendió dos veces ante Alexander Volkanovski.',
    ),
  }],
  'valentina shevchenko': [{
    date: '2018-12-08', opponent: 'Joanna Jedrzejczyk',
    title: copy('O título do peso mosca', 'The flyweight title', 'Le titre des poids mouches', 'El título del peso mosca'),
    story: copy(
      'Valentina Shevchenko venceu Joanna Jędrzejczyk por decisão unânime no UFC 231 e conquistou o cinturão vago dos moscas. Fez sete defesas antes de perder o título para Alexa Grasso em 2023.',
      'Valentina Shevchenko beat Joanna Jędrzejczyk by unanimous decision at UFC 231 to win the vacant flyweight belt. She made seven defenses before losing the title to Alexa Grasso in 2023.',
      'Valentina Shevchenko a battu Joanna Jędrzejczyk par décision unanime à l’UFC 231 pour remporter le titre vacant des mouches. Elle l’a défendu sept fois avant de le perdre face à Alexa Grasso en 2023.',
      'Valentina Shevchenko venció a Joanna Jędrzejczyk por decisión unánime en UFC 231 y ganó el título vacante del peso mosca. Lo defendió siete veces antes de perderlo ante Alexa Grasso en 2023.',
    ),
  }],
  'jose aldo': [{
    date: '2011-04-30', opponent: 'Mark Hominick',
    title: copy('Do WEC ao cinturão do UFC', 'From the WEC to the UFC belt', 'Du WEC au titre de l’UFC', 'Del WEC al cinturón de la UFC'),
    story: copy(
      'José Aldo chegou ao UFC como campeão dos penas do WEC. Na primeira defesa no UFC, venceu Mark Hominick por decisão unânime diante do público de Toronto.',
      'José Aldo entered the UFC as the reigning WEC featherweight champion. In his first UFC title defense, he beat Mark Hominick by unanimous decision in Toronto.',
      'José Aldo est arrivé à l’UFC avec le titre des plumes du WEC. Pour sa première défense à l’UFC, il a battu Mark Hominick par décision unanime à Toronto.',
      'José Aldo llegó a la UFC como campeón del peso pluma de WEC. En su primera defensa en la UFC venció a Mark Hominick por decisión unánime en Toronto.',
    ),
  }],
  'max holloway': [{
    date: '2017-06-03', opponent: 'Jose Aldo',
    title: copy('A unificação no Rio', 'Unifying the title in Rio', 'L’unification du titre à Rio', 'La unificación en Río'),
    story: copy(
      'Max Holloway unificou o título dos penas ao vencer José Aldo por nocaute técnico no Rio de Janeiro, no UFC 212. Repetiu o resultado na revanche, no UFC 218.',
      'Max Holloway unified the featherweight title by stopping José Aldo in Rio de Janeiro at UFC 212. He won the rematch by TKO as well, at UFC 218.',
      'Max Holloway a unifié le titre des plumes en battant José Aldo par TKO à Rio de Janeiro, à l’UFC 212. Il a également remporté la revanche par TKO à l’UFC 218.',
      'Max Holloway unificó el título del peso pluma al vencer a José Aldo por nocaut técnico en Río de Janeiro, en UFC 212. Repitió el resultado en la revancha de UFC 218.',
    ),
  }],
  'conor mcgregor': [{
    date: '2016-11-12', opponent: 'Eddie Alvarez',
    title: copy('Dois cinturões no Madison Square Garden', 'Two belts at Madison Square Garden', 'Deux ceintures au Madison Square Garden', 'Dos cinturones en el Madison Square Garden'),
    story: copy(
      'Conor McGregor nocauteou Eddie Alvarez no UFC 205. Já campeão dos penas, tornou-se o primeiro lutador a deter dois cinturões do UFC ao mesmo tempo.',
      'Conor McGregor stopped Eddie Alvarez at UFC 205. Already the featherweight champion, he became the first fighter to hold two UFC belts at the same time.',
      'Conor McGregor a battu Eddie Alvarez par TKO à l’UFC 205. Déjà champion des plumes, il est devenu le premier combattant à détenir deux ceintures de l’UFC en même temps.',
      'Conor McGregor noqueó a Eddie Alvarez en UFC 205. Ya era campeón del peso pluma y se convirtió en el primer peleador con dos cinturones de la UFC al mismo tiempo.',
    ),
  }],
  'daniel cormier': [{
    date: '2018-07-07', opponent: 'Stipe Miocic',
    title: copy('O segundo cinturão', 'A second UFC belt', 'Une deuxième ceinture à l’UFC', 'Un segundo cinturón de la UFC'),
    story: copy(
      'Daniel Cormier já era campeão dos meio-pesados quando nocauteou Stipe Miocic no primeiro round do UFC 226 e conquistou o cinturão dos pesados. Defendeu o novo título contra Derrick Lewis.',
      'Daniel Cormier already held the light heavyweight belt when he knocked out Stipe Miocic in the first round at UFC 226 to win the heavyweight title. He defended his new belt against Derrick Lewis.',
      'Daniel Cormier détenait déjà le titre des mi-lourds lorsqu’il a mis Stipe Miocic KO au premier round à l’UFC 226 pour remporter celui des lourds. Il a défendu sa nouvelle ceinture contre Derrick Lewis.',
      'Daniel Cormier ya era campeón del peso semipesado cuando noqueó a Stipe Miocic en el primer asalto de UFC 226 y ganó el título de los pesados. Defendió el nuevo cinturón ante Derrick Lewis.',
    ),
  }],
  'ronda rousey': [{
    date: '2013-02-23', opponent: 'Liz Carmouche',
    title: copy('A primeira luta feminina do UFC', 'The UFC’s first women’s fight', 'Le premier combat féminin de l’UFC', 'La primera pelea femenina de la UFC'),
    story: copy(
      'Ronda Rousey finalizou Liz Carmouche com uma chave de braço no UFC 157, a primeira luta feminina da organização. Foi a primeira de suas seis defesas do cinturão dos galos.',
      'Ronda Rousey submitted Liz Carmouche with an armbar at UFC 157, the promotion’s first women’s fight. It was the first of her six bantamweight title defenses.',
      'Ronda Rousey a soumis Liz Carmouche sur une clé de bras à l’UFC 157, lors du premier combat féminin de l’organisation. C’était la première de ses six défenses du titre des coqs.',
      'Ronda Rousey sometió a Liz Carmouche con una palanca de brazo en UFC 157, la primera pelea femenina de la organización. Fue la primera de sus seis defensas del cinturón del peso gallo.',
    ),
  }],
}
