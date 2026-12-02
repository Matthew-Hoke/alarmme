// quotes.js: the morning reading. A thought for the start of the day from the Stoics (Marcus
// Aurelius, Seneca, Epictetus), David Goggins, modern voices and myth (Camus' Sisyphus, Hermes via
// the Kybalion, Nietzsche, Frankl…) and anime, on five themes: gratitude, hunger (drive and
// discipline), angst, sin (doing wrong, and owning it) and hope (the hopecore one).
// Modern and anime lines are short quotes, checked against their sources by search; where
// translations or subtitles differ, `source` says so.
// Every Stoic quote is word for word from a public-domain translation (George Long's Marcus
// Aurelius, 1862, and Epictetus' Discourses, 1877; Elizabeth Carter's Enchiridion, 1758; Richard
// Mott Gummere's Seneca, 1917-1925), checked against the online texts linked in `url`. The
// "story" under each one is written for alarmMe: what the passage is about, in plain words.
// Goggins' lines are short quotes from his book; his two practices are in our words.
// Pure data and functions: tested in test/quotes.test.mjs.

export const THEMES = ['gratitude', 'hunger', 'angst', 'sin', 'hope'];
export const THEME_NAMES = { gratitude: 'Gratitude', hunger: 'Hunger', angst: 'Angst', sin: 'Sin', hope: 'Hope' };
// Who the readings come from: the Stoics; David Goggins; modern voices and myth (Camus' Sisyphus,
// Hermes and the Kybalion, Nietzsche, Dostoevsky, Frankl, Mister Rogers, Bruce Lee…); and anime.
export const GROUPS = ['stoic', 'goggins', 'modern', 'anime'];
export const GROUP_NAMES = { stoic: 'Stoics', goggins: 'Goggins', modern: 'Modern', anime: 'Anime' };

const MA = 'Marcus Aurelius', SE = 'Seneca', EP = 'Epictetus', DG = 'David Goggins';
const LONG_MA = 'Translated by George Long (1862)';
const LONG_EP = 'Translated by George Long (1877)';
const CARTER = 'Translated by Elizabeth Carter (1758)';
const GUMMERE = 'Translated by Richard Mott Gummere (1917-1925)';
const MED = (book, word) => `http://classics.mit.edu/Antoninus/meditations.${book}.${word}.html`;
const LETTER = (n) => `https://en.wikisource.org/wiki/Moral_letters_to_Lucilius/Letter_${n}`;
const ENCH = 'http://classics.mit.edu/Epictetus/epicench.html';
const DISC = (book, word) => `http://classics.mit.edu/Epictetus/discourses.${book}.${word}.html`;

export const QUOTES = [
  // ---------------------------------------------------------------- gratitude
  { id: 'ma-1-17', theme: 'gratitude', who: MA, source: 'Meditations, Book 1', credit: LONG_MA, url: MED(1, 'one'),
    quote: 'To the gods I am indebted for having good grandfathers, good parents, a good sister, good teachers, good associates, good kinsmen and friends, nearly everything good.',
    story: 'Book 1 of the Meditations is one long thank-you list. Marcus goes person by person through his family and teachers and writes down what each one gave him: his grandfather\'s good temper, his mother\'s plain way of living, a tutor who taught him to work hard and want little. This last note thanks the gods for all of it. It\'s signed "Among the Quadi at the Granua": he wrote it in an army camp on the Danube frontier, in the middle of a war. Try it this morning: name three people, and one thing each of them taught you.' },
  { id: 'ma-7-27', theme: 'gratitude', who: MA, source: 'Meditations, Book 7', credit: LONG_MA, url: MED(7, 'seven'),
    quote: 'Think not so much of what thou hast not as of what thou hast: but of the things which thou hast select the best, and then reflect how eagerly they would have been sought, if thou hadst them not.',
    story: 'Marcus\'s trick for wanting less: stop counting what\'s missing. Look at what you already have, pick out the best of it, and imagine how hard you\'d chase it if it were gone. Then, in the same breath, he adds a warning: enjoy these things, but don\'t get so attached that losing them would knock you over. Gratitude without clinging.' },
  { id: 'ma-6-48', theme: 'gratitude', who: MA, source: 'Meditations, Book 6', credit: LONG_MA, url: MED(6, 'six'),
    quote: 'When thou wishest to delight thyself, think of the virtues of those who live with thee…',
    story: 'When you want to feel good, Marcus says, think about the good in the people around you: one person\'s energy, another\'s modesty, another\'s generosity. Nothing lifts the mood like good character seen up close, so keep those examples in front of you. A cheap, reliable joy: notice one good thing in someone you\'ll see today.' },
  { id: 'ep-d-1-16', theme: 'gratitude', who: EP, source: 'Discourses 1.16, "Of Providence"', credit: LONG_EP, url: DISC(1, 'one'),
    quote: 'For what else can I do, a lame old man, than sing hymns to God?',
    story: 'Epictetus was born a slave and walked with a limp his whole life. In this lecture he points at ordinary gifts, like milk, cheese and wool, and says that if we understood our lives we would give thanks while we dig, plough and eat. "If then I was a nightingale, I would do the part of a nightingale." A bird sings; a thinking person gives thanks. "This is my work; I do it, nor will I desert this post," he says, and he asks his students to join the song.' },
  { id: 'se-81', theme: 'gratitude', who: SE, source: 'Letters to Lucilius 81, "On Benefits"', credit: GUMMERE, url: LETTER(81),
    quote: 'The ungrateful man tortures and torments himself…',
    story: 'Seneca argues that gratitude is mostly for your own sake: "gratitude is a good thing for ourselves," because "the reward for all the virtues lies in the virtues themselves." The ungrateful person resents the gifts he was given and blows up every wrong done to him, so he suffers twice. The grateful person keeps the gift, and the good of having noticed it.' },

  // ---------------------------------------------------------------- hunger
  { id: 'ma-5-1', theme: 'hunger', who: MA, source: 'Meditations, Book 5', credit: LONG_MA, url: MED(5, 'five'),
    quote: 'In the morning when thou risest unwillingly, let this thought be present—I am rising to the work of a human being.',
    story: 'Even the emperor didn\'t want to get out of bed. Marcus argues with himself under the covers: was he made to lie there and keep warm? It\'s nicer in here, he admits. Then he points at the plants, the birds, the ants, the spiders and the bees, each doing its own work to keep the world in order, and asks why he won\'t do the work of a human being. Your alarm just went off. Same argument, same answer.' },
  { id: 'ma-10-16', theme: 'hunger', who: MA, source: 'Meditations, Book 10', credit: LONG_MA, url: MED(10, 'ten'),
    quote: 'No longer talk at all about the kind of man that a good man ought to be, but be such.',
    story: 'Late in the Meditations, Marcus catches himself writing yet again about what a good person should be, and stops. Enough describing. Be it. One sentence, no wiggle room. Pick one thing the person you keep describing would do today, and do that.' },
  { id: 'ep-e-50', theme: 'hunger', who: EP, source: 'Enchiridion 50', credit: CARTER, url: ENCH,
    quote: 'How long, then, will you put off thinking yourself worthy of the highest improvements and follow the distinctions of reason?',
    story: 'Epictetus to a student who keeps waiting for the right moment. You know the principles: what teacher are you still waiting for? You\'re grown, not a boy. Put it off day after day and a whole life slips by with no progress. The contest is now and it can\'t be postponed; ground is won or lost in a single moment. Socrates became Socrates by following reason in everything.' },
  { id: 'ep-d-1-18', theme: 'hunger', who: EP, source: 'Discourses 1.18', credit: LONG_EP, url: DISC(1, 'one'),
    quote: 'Therefore we ought to exercise ourselves in small things and, beginning with them, to proceed to the greater.',
    story: 'From a lecture on not getting angry at other people\'s mistakes. A tyrant can chain your leg, Epictetus says, but not your will. That strength is trained, and you start small: a headache, an earache, a slow helper, met without groaning inside. Win the little rounds first, then take on bigger ones, until you\'re like an athlete nobody can beat.' },
  { id: 'se-1', theme: 'hunger', who: SE, source: 'Letters to Lucilius 1, "On Saving Time"', credit: GUMMERE, url: LETTER(1),
    quote: 'Nothing, Lucilius, is ours, except time.',
    story: 'The first of Seneca\'s 124 letters to his friend Lucilius. Set yourself free, he says: gather and save your time. Most of life slips away doing badly, doing nothing, or doing what doesn\'t matter. People keep careful count of every cheap thing they borrow but never of the time they\'re given, and "time is the one loan which even a grateful recipient cannot repay." Hold on to today\'s task. Don\'t wait on tomorrow.' },
  { id: 'se-18', theme: 'hunger', who: SE, source: 'Letters to Lucilius 18, "On Festivals and Fasting"', credit: GUMMERE, url: LETTER(18),
    quote: 'If you would not have a man flinch when the crisis comes, train him before it comes.',
    story: 'December in Rome, the Saturnalia, and the whole city is feasting. Seneca\'s advice: in the middle of plenty, set aside a few days to live on the plainest, cheapest food and rough clothes, and ask yourself, "Is this the condition that I feared?" A soldier drills in peacetime so he doesn\'t flinch in war. Choose a little hunger now, and the hunger you don\'t choose loses its hold on you.' },
  { id: 'dg-soft', theme: 'hunger', who: DG, source: 'Can\'t Hurt Me (2018)',
    quote: 'You are in danger of living a life so comfortable and soft, that you will die without ever realizing your true potential.',
    story: 'David Goggins grew up poor and abused, and in his twenties was nearly 300 pounds, spraying for cockroaches on the night shift. He turned himself into a Navy SEAL, an Army Ranger and an ultramarathoner. In Can\'t Hurt Me he puts it bluntly: comfort is the danger. The book is built around challenges that make you pick the hard thing on purpose. Start with one small thing you\'ve been avoiding.' },
  { id: 'dg-done', theme: 'hunger', who: DG, source: 'Can\'t Hurt Me (2018)',
    quote: 'I don\'t stop when I\'m tired. I stop when I\'m done.',
    story: 'A line Goggins made his own (versions of the saying are older than him). Underneath it is his idea that the first time your mind says you\'re finished, you\'re nowhere near it. Tired is a feeling. Done is when the job is.' },
  { id: 'dg-40', theme: 'hunger', who: DG, source: 'The 40% Rule, as it\'s usually quoted',
    quote: 'When your mind is telling you you\'re done, you\'re really only 40 percent done.',
    story: 'The idea that made Goggins famous, first through Jesse Itzler\'s book Living with a SEAL (2015), about the month Goggins lived with him, and then in Can\'t Hurt Me. It isn\'t a measured number, and the wording changes from telling to telling. The point is that the first "I\'m done" is your mind protecting your comfort, not your real limit.' },

  // ---------------------------------------------------------------- angst
  { id: 'se-13', theme: 'angst', who: SE, source: 'Letters to Lucilius 13, "On Groundless Fears"', credit: GUMMERE, url: LETTER(13),
    quote: 'There are more things, Lucilius, likely to frighten us than there are to crush us; we suffer more often in imagination than in reality.',
    story: 'Seneca names three ways we hurt ourselves ahead of time: we exaggerate trouble, we imagine it, and we suffer it before it arrives. Some things torment us more than they should, some before they should, and some that never should at all. So don\'t be unhappy before the crisis comes. It may never come.' },
  { id: 'se-5', theme: 'angst', who: `${SE}, quoting Hecato`, source: 'Letters to Lucilius 5, "The Philosopher\'s Mean"', credit: GUMMERE, url: LETTER(5),
    quote: '"Cease to hope," he says, "and you will cease to fear."',
    story: 'Seneca is quoting Hecato, another Stoic. Hope and fear look like opposites, but they\'re chained together like a prisoner and the soldier guarding him: "fear follows hope." Both come from a mind that lives too far ahead and won\'t settle into the present. Do today. Let tomorrow be tomorrow\'s.' },
  { id: 'ep-e-5', theme: 'angst', who: EP, source: 'Enchiridion 5', credit: CARTER, url: ENCH,
    quote: 'Men are disturbed, not by things, but by the principles and notions which they form concerning things.',
    story: 'Death isn\'t terrible, Epictetus says, or Socrates would have thought so; the terror is in our idea of it. So when you\'re upset, check your own judgment first. He describes three stages: the untaught person blames others, the beginner blames himself, and the one who has learned blames nobody.' },
  { id: 'ep-e-1', theme: 'angst', who: EP, source: 'Enchiridion 1', credit: CARTER, url: ENCH,
    quote: 'Some things are in our control and others not.',
    story: 'The first line of Epictetus\' handbook, and the whole of Stoicism in small. Yours: your opinions, what you go after, what you want and what you avoid, your own actions. Not yours: your body, your property, your reputation, your position. Treat what isn\'t yours as if it were and you\'ll be frustrated and blaming everyone. Keep to what is, and nothing can force you or hold you back. Before you check your phone, sort today\'s worries into those two piles.' },
  { id: 'ma-8-47', theme: 'angst', who: MA, source: 'Meditations, Book 8', credit: LONG_MA, url: MED(8, 'eight'),
    quote: 'If thou art pained by any external thing, it is not this thing that disturbs thee, but thy own judgement about it.',
    story: 'The hurt comes from your judgment about the thing, not the thing itself, Marcus writes, and a judgment is something you can drop right now. And if what bothers you is something you aren\'t doing, then do it instead of complaining.' },
  { id: 'ma-7-8', theme: 'angst', who: MA, source: 'Meditations, Book 7', credit: LONG_MA, url: MED(7, 'seven'),
    quote: 'Let not future things disturb thee, for thou wilt come to them, if it shall be necessary, having with thee the same reason which now thou usest for present things.',
    story: 'Marcus on worrying about tomorrow: if you have to face it, you\'ll face it with the same mind you\'re using right now, and that mind is handling today. Tomorrow\'s problems get tomorrow\'s you, with the same tools.' },
  { id: 'dg-jar', theme: 'angst', who: DG, source: 'Can\'t Hurt Me (2018)', practice: 'The Cookie Jar',
    quote: 'Keep a list of the hard things you\'ve already got through, and reach into it when your mind starts begging you to quit.',
    story: 'Goggins calls it his cookie jar: a store of every hard thing he survived and every win he earned, kept so he can reach in mid-race, when doubt is loudest, and remind himself what he\'s capable of. It works on ordinary mornings too. Write down three hard things you\'ve already done, and keep the list where you\'ll see it.' },

  // ---------------------------------------------------------------- sin
  { id: 'se-28', theme: 'sin', who: `${SE}, quoting Epicurus`, source: 'Letters to Lucilius 28, "On Travel as a Cure for Discontent"', credit: GUMMERE, url: LETTER(28),
    quote: 'The knowledge of sin is the beginning of salvation.',
    story: 'Seneca borrows this from Epicurus, the founder of a rival school, and calls it a noble saying. Someone who doesn\'t know he\'s doing wrong doesn\'t want to be corrected, so "you must discover yourself in the wrong before you can reform yourself." Be your own prosecutor first, then your judge, and only last your defender.' },
  { id: 'ma-9-4', theme: 'sin', who: MA, source: 'Meditations, Book 9', credit: LONG_MA, url: MED(9, 'nine'),
    quote: 'He who does wrong does wrong against himself. He who acts unjustly acts unjustly to himself, because he makes himself bad.',
    story: 'Every wrong lands first on the one who does it, Marcus says: it makes you a worse person. That turns the usual math around. Doing right isn\'t a favor to the world; it\'s what keeps you the person you want to be.' },
  { id: 'ma-2-1', theme: 'sin', who: MA, source: 'Meditations, Book 2', credit: LONG_MA, url: MED(2, 'two'),
    quote: 'Begin the morning by saying to thyself, I shall meet with the busy-body, the ungrateful, arrogant, deceitful, envious, unsocial.',
    story: 'Marcus\'s morning routine was to expect difficult people. They act that way, he says, because they don\'t know good from bad. But none of them can make you do wrong, and you can\'t hate them either, because we\'re made to work together, like hands, like feet, like eyelids, like the upper and lower rows of teeth. Working against each other goes against nature.' },
  { id: 'ma-7-71', theme: 'sin', who: MA, source: 'Meditations, Book 7', credit: LONG_MA, url: MED(7, 'seven'),
    quote: 'It is a ridiculous thing for a man not to fly from his own badness, which is indeed possible, but to fly from other men\'s badness, which is impossible.',
    story: 'You can\'t escape other people\'s faults; there will always be some. You can escape your own. Marcus finds it absurd that we mostly do the opposite: fret about everyone else and go easy on ourselves.' },
  { id: 'ma-8-59', theme: 'sin', who: MA, source: 'Meditations, Book 8', credit: LONG_MA, url: MED(8, 'eight'),
    quote: 'Men exist for the sake of one another. Teach them then or bear with them.',
    story: 'The whole note is these two sentences. When someone gets it wrong, Marcus leaves two choices: show them better, or put up with them. Getting even isn\'t one of them.' },
  { id: 'ep-d-2-9', theme: 'sin', who: EP, source: 'Discourses 2.9', credit: LONG_EP, url: DISC(2, 'two'),
    quote: 'Thus modest actions preserve the modest man, and immodest actions destroy him…',
    story: 'A carpenter is kept a carpenter by doing carpentry, Epictetus says, and character works the same way: "each man is improved and preserved by corresponding acts." Modest acts keep you modest; angry acts make you angrier. Every action feeds a habit. Want to be someone different? Stop feeding the old habit and start feeding the new one, one small act at a time.' },
  { id: 'dg-mirror', theme: 'sin', who: DG, source: 'Can\'t Hurt Me (2018)', practice: 'The Accountability Mirror',
    quote: 'Put your goals, and the hard truths you\'ve been dodging, on sticky notes on your mirror, and face them every morning.',
    story: 'At his lowest, Goggins started talking to himself in the bathroom mirror with no excuses, then taped notes to it: the goals, and the honest reasons he wasn\'t there yet. As he met one he moved to the next. The mirror is the one face you can\'t fool. Put one note on yours today.' },

  // ---------------------------------------------------------------- hope (and the hopecore crowd)
  { id: 'ma-5-20', theme: 'hope', who: MA, source: 'Meditations, Book 5', credit: LONG_MA, url: MED(5, 'five'),
    quote: '…the mind converts and changes every hindrance to its activity into an aid; and so that which is a hindrance is made a furtherance to an act…',
    story: 'This is the passage behind Ryan Holiday\'s 2014 bestseller The Obstacle Is the Way. People can block what Marcus does, he says, but not his intentions or his attitude, because the mind turns whatever gets in its way into something to work with. The thing in your way this morning is part of the road, not the end of it.' },
  { id: 'camus-sisyphus', group: 'modern', theme: 'hope', who: 'Albert Camus', source: 'The Myth of Sisyphus (1942), translated by Justin O\'Brien',
    quote: 'One must imagine Sisyphus happy.',
    story: 'In Greek myth the gods punish Sisyphus by making him push a boulder up a mountain, watch it roll back down, and start again, forever. Camus, writing in the middle of the war, says a lot of life feels like that: the same climb every morning. His answer isn\'t to escape the rock but to own it: "The struggle itself toward the heights is enough to fill a man\'s heart." Your rock today might be an 8 a.m. class. Push it like it\'s yours.' },
  { id: 'camus-summer', group: 'modern', theme: 'hope', who: 'Albert Camus', source: 'Return to Tipasa (1952); English versions vary',
    quote: 'In the middle of winter I at last discovered that there was in me an invincible summer.',
    story: 'Tipasa is a town of Roman ruins on the Algerian coast where Camus spent bright days when he was young. Years later, after the war and a long dark stretch, he went back in winter, in the rain, half afraid the place had lost its light. It hadn\'t, and neither had he. Hopecore before hopecore: something in you stays warm whatever season you\'re in.' },
  { id: 'kybalion-above', group: 'modern', theme: 'hope', who: 'The Kybalion, after Hermes Trismegistus', source: 'The Kybalion (1908), the Principle of Correspondence', credit: 'Public domain', url: 'https://www.gutenberg.org/ebooks/14209',
    quote: 'As above, so below; as below, so above.',
    story: 'The Kybalion, published in 1908 by three anonymous "Initiates", sets out seven principles credited to Hermes Trismegistus, a legendary sage who blends the Greek god Hermes with the Egyptian god Thoth. This one says the same patterns repeat at every level. For a morning, read it small: how you do one thing is how you do everything. Make your bed, keep one promise, and the big picture starts to match.' },
  { id: 'rogers-helpers', group: 'modern', theme: 'hope', who: 'Fred Rogers', source: 'His mother\'s advice, as he told it',
    quote: 'Look for the helpers. You will always find people who are helping.',
    story: 'Mister Rogers said that when he was a boy and saw scary things in the news, his mother told him to look for the helpers. He passed it on to generations of kids, and after every disaster people share it again. When the headlines are heavy, find the helpers. Then be one: hold a door, answer a text, share your notes.' },
  { id: 'nietzsche-why', group: 'modern', theme: 'hope', who: 'Friedrich Nietzsche', source: 'Twilight of the Idols (1889), as quoted by Viktor Frankl',
    quote: 'He who has a why to live can bear with almost any how.',
    story: 'A one-line maxim from Twilight of the Idols, translated many ways. Viktor Frankl made it famous: in the camps he saw that people who had something to live for, someone waiting for them or work to finish, could bear almost anything. Find your why for today, even a small one, and the how gets lighter.' },
  { id: 'anime-kamina', group: 'anime', theme: 'hope', who: 'Kamina', source: 'Gurren Lagann, episode 1 (2007); subtitles vary, fans know it as "Believe in the me that believes in you"',
    quote: 'Don\'t believe in yourself. Believe in me! Believe in the Kamina who believes in you!',
    story: 'Simon is a shy kid digging tunnels in an underground village. Kamina, the loud big-brother figure who dreams of the surface, keeps telling him he can do more than he thinks, lending Simon his own belief until Simon grows some of his own. Later Kamina tells him to believe in himself instead. Borrow someone\'s belief until yours grows in.' },

  // ---------------------------------------------------------------- modern voices and anime, on the four themes
  { id: 'rogers-ten', group: 'modern', theme: 'gratitude', who: 'Fred Rogers', source: 'Lifetime Achievement speech, Daytime Emmy Awards, 1997',
    quote: '…ten seconds to think of the people who have helped you become who you are.',
    story: 'Accepting a lifetime award in a hall full of TV stars, Fred Rogers asked everyone to spend ten seconds in silence on the people who had cared about them and helped them grow, and he timed it on his watch. People in the audience cried. Try it now, before you get up: ten seconds, one name.' },
  { id: 'anime-hiluluk', group: 'anime', theme: 'gratitude', who: 'Dr. Hiluluk', source: 'One Piece, Drum Island arc; English versions vary',
    quote: 'When do you think people die? … It\'s when they are forgotten.',
    story: 'Dr. Hiluluk is a broke, failed doctor with a huge heart who dreams of curing his country\'s sick spirit with cherry blossoms. He says this to Chopper, the outcast reindeer he took in. He dies soon after, but lives on in Chopper, who becomes a doctor to carry his dream. The people who shaped you are still alive in what you do. Thank them by doing it well.' },
  { id: 'jobs-hungry', group: 'modern', theme: 'hunger', who: 'Steve Jobs', source: 'Stanford commencement speech, 2005',
    quote: 'Stay hungry. Stay foolish.',
    story: 'Jobs ended his Stanford speech with the farewell printed on the back cover of the last issue of the Whole Earth Catalog, a magazine he loved as a teenager, and said he had always wished it for himself. Hungry: never get comfortable. Foolish: willing to look dumb trying something new. In the same speech he told of asking the mirror each morning whether he\'d want to do today\'s plans if it were his last day.' },
  { id: 'jocko-discipline', group: 'modern', theme: 'hunger', who: 'Jocko Willink', source: 'Discipline Equals Freedom: Field Manual (2017)',
    quote: 'Discipline equals freedom.',
    story: 'Jocko Willink is a retired Navy SEAL officer who led SEALs in Iraq, known for posting a photo of his watch at 4:30 every morning. His idea is simple: the hard choice now buys freedom later. Getting up, training and studying when you don\'t feel like it pays you back in time, health and options down the road.' },
  { id: 'anime-eren', group: 'anime', theme: 'hunger', who: 'Eren Yeager', source: 'Attack on Titan',
    quote: 'If you win, you live. If you lose, you die. If you don\'t fight, you can\'t win.',
    story: 'Eren says this as a kid, when Mikasa freezes in a life-or-death moment, and it snaps her into action. Your mornings aren\'t that dramatic, but the logic still holds: you can\'t win a day you never step into. Get up and get in it.' },
  { id: 'anime-lee', group: 'anime', theme: 'hunger', who: 'Rock Lee', source: 'Naruto',
    quote: 'A dropout will beat a genius through hard work.',
    story: 'Rock Lee can\'t use ninjutsu or genjutsu, the techniques almost every ninja depends on. So he trains nothing but taijutsu, hand-to-hand combat, harder than anyone, under his teacher Might Guy. In the Chunin Exams he pushes the terrifying Gaara further than anyone expected. Talent is a head start, not a finish line.' },
  { id: 'frankl-attitude', group: 'modern', theme: 'angst', who: 'Viktor Frankl', source: 'Man\'s Search for Meaning (1946)',
    quote: 'Everything can be taken from a man but one thing: the last of the human freedoms—to choose one\'s attitude in any given set of circumstances, to choose one\'s own way.',
    story: 'Viktor Frankl was a Viennese psychiatrist who survived Auschwitz and other Nazi camps; his wife, his parents and his brother died in them. He saw prisoners walk through the huts comforting others and giving away their last piece of bread. They proved, he wrote, that the camp could take everything but this. You don\'t control what happens this morning. You do control how you meet it.' },
  { id: 'lee-water', group: 'modern', theme: 'angst', who: 'Bruce Lee', source: 'Interview with Pierre Berton, 1971',
    quote: 'Be water, my friend.',
    story: 'From a 1971 TV interview. Put water in a cup and it becomes the cup; put it in a bottle and it becomes the bottle. Water can flow, or it can crash. Lee\'s point: don\'t lock yourself into one rigid way of fighting, or of living. When the day changes shape, change with it and keep moving. Decades later, protesters in Hong Kong made "Be water" their motto.' },
  { id: 'kybalion-rhythm', group: 'modern', theme: 'angst', who: 'The Kybalion, after Hermes Trismegistus', source: 'The Kybalion (1908), the Principle of Rhythm', credit: 'Public domain', url: 'https://www.gutenberg.org/ebooks/14209',
    quote: 'Everything flows, out and in; everything has its tides; all things rise and fall…',
    story: 'The Kybalion\'s Principle of Rhythm: everything swings like a pendulum, out and back, and moods do too. A bad morning is a swing, not a verdict, and it swings back. The book\'s advice is to notice the swing and refuse to be carried all the way with it. Stay a little above it, and wait for the tide to turn.' },
  { id: 'dostoevsky-lie', group: 'modern', theme: 'sin', who: 'Fyodor Dostoevsky', source: 'The Brothers Karamazov (1880)', credit: 'Translated by Constance Garnett (1912); some editions read "do not"', url: 'https://www.gutenberg.org/ebooks/28054',
    quote: 'Above all, don\'t lie to yourself.',
    story: 'The wise old monk Zossima says this to Fyodor Karamazov, a liar and a clown who can\'t stop performing. Someone who lies to himself, Zossima warns, ends up unable to tell the truth inside him or around him, and stops respecting himself and everyone else. The first lie of the day is usually to yourself: "five more minutes". Start honest.' },
  { id: 'anime-thors', group: 'anime', theme: 'sin', who: 'Thors', source: 'Vinland Saga; translations vary',
    quote: 'You have no enemies. No one has any enemies. There is no one in this world you should hurt.',
    story: 'Thors was once one of the most feared warriors of the Viking world, and he walked away from it. He tells his son Thorfinn this shortly before he is killed. Thorfinn spends years chasing revenge anyway, and only much later understands it and swears off violence for good. Strength that doesn\'t need an enemy is the hardest kind.' },
  { id: 'anime-ed', group: 'anime', theme: 'sin', who: 'Edward Elric', source: 'Fullmetal Alchemist: Brotherhood; translations vary',
    quote: 'A lesson without pain is meaningless. That\'s because you cannot gain something without sacrificing something else in return.',
    story: 'As kids, the Elric brothers broke alchemy\'s greatest taboo, trying to bring their mother back from the dead. Al lost his whole body, Ed an arm and a leg. Equivalent exchange: nothing is gained without giving something up. The series ends on this idea: pain you face and work through becomes the strongest part of you. Your mistakes can be that too, if you own them.' },
];
for (const q of QUOTES) if (!q.group) q.group = q.who === DG ? 'goggins' : 'stoic';

// Which readings you get: the themes and the groups you picked (at least one of each).
// An older setting { goggins: false } still leaves Goggins out.
export const cleanReading = (r) => {
  const themes = Array.isArray(r?.themes) ? THEMES.filter((t) => r.themes.includes(t)) : [...THEMES];
  let groups = Array.isArray(r?.groups) ? GROUPS.filter((g) => r.groups.includes(g)) : GROUPS.filter((g) => g !== 'goggins' || r?.goggins !== false);
  if (!groups.length) groups = [...GROUPS];
  return { themes: themes.length ? themes : [...THEMES], groups, voice: r?.voice !== false };
};
export const pool = (r) => {
  const c = cleanReading(r);
  const list = QUOTES.filter((q) => c.themes.includes(q.theme) && c.groups.includes(q.group));
  return list.length ? list : QUOTES.filter((q) => c.groups.includes(q.group)); // a theme with nothing from those groups: any theme
};

// A fixed shuffle (by id) so the days walk through every reading before any repeats, mixing themes.
const hash = (s) => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const dayNumber = (key) => { const [y, m, d] = key.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400e3); };
// The reading for a date ('2026-12-02'); skip = how many times "Another" was tapped that day.
export function readingFor(key, r, skip = 0) {
  const list = pool(r).sort((a, b) => hash(a.id) - hash(b.id) || (a.id < b.id ? -1 : 1));
  const n = list.length;
  return list[(((dayNumber(key) + skip) % n) + n) % n];
}

// What the voice says when the alarm turns off, before "Good morning": the quote, then who said it
// ("No longer talk at all about … but be such. Marcus Aurelius."); a practice starts with its name.
export function spokenReading(q) {
  if (!q) return '';
  let text = q.quote.replace(/^…\s*/, '').replace(/\s*…$/, '').replace(/\s*…\s*/g, ' ').replace(/[“”"]/g, '').trim();
  if (!/[.!?]$/.test(text)) text += '.';
  return q.practice ? `${q.practice}, from ${q.who}. ${text}` : `${text} ${q.who}.`;
}
