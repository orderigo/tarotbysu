/**
 * Tarot card data — full 78-card deck (Rider–Waite–Smith structure).
 * Burmese names + concise meaning keywords used by the voice agent.
 *
 * Major Arcana (22): numbered 0–21, each with a full name + meaning.
 * Minor Arcana (56): four suits (Wands, Cups, Swords, Pentacles),
 *   each Ace–10 + Page/Knight/Queen/King.
 */

export const SUITS = {
  wands: {en: 'Wands', my: 'တံမှို့', element: 'Fire'},
  cups: {en: 'Cups', my: 'ခွက်', element: 'Water'},
  swords: {en: 'Swords', my: 'ထီးသန့်', element: 'Air'},
  pentacles: {en: 'Pentacles', my: 'ပြားသန့်', element: 'Earth'}
}

export const RANK_NAMES = {
  1: {en: 'Ace', my: 'ပထမ'},
  2: {en: 'Two', my: 'နှစ်'},
  3: {en: 'Three', my: 'သုံး'},
  4: {en: 'Four', my: 'လေး'},
  5: {en: 'Five', my: 'ငါး'},
  6: {en: 'Six', my: 'ခြောက်'},
  7: {en: 'Seven', my: 'ခုနစ်'},
  8: {en: 'Eight', my: 'ရှစ်'},
  9: {en: 'Nine', my: 'ကိုး'},
  10: {en: 'Ten', my: 'ဆယ်'},
  11: {en: 'Page', my: 'လေယာဉ်'},
  12: {en: 'Knight', my: 'မြင်းသူရ'},
  13: {en: 'Queen', my: 'ဘုရင်မ'},
  14: {en: 'King', my: 'ဘုရင်'}
}

/** Major Arcana: 0 The Fool … 21 The World. */
export const MAJOR_ARCANA = [
  {id: 0, en: 'The Fool', my: 'ရူးသွပ်သူ', upright: 'အသစ်စတင်ခြင်း၊ စွန့်လွှတ်ဝံ့သော၊ လွတ်လပ်သော', reversed: 'မုန်းတီး၊ အန္တရာယ်မြင်သော၊ မဆင်မခြင်'},
  {id: 1, en: 'The Magician', my: 'ဆရာ့ဆရာ', upright: 'အစွမ်းအစ၊ ဖန်တီးနိုင်စွမ်း၊ အလိုကိုင်း', reversed: 'လိမ်လည်၊ အစွမ်းမဆောင်နိုင်၊ အသုံးချ'},
  {id: 2, en: 'The High Priestess', my: 'အမြဲတမ်း ဆရာမ', upright: 'သိမ်မွေ့သော၊ ဆက်ဆံမှု၊ ပညာ', reversed: 'အမျက်ထွက်၊ လျှို့ဝှက်ကြောင်း'},
  {id: 3, en: 'The Empress', my: 'ဘုရင်မကြီး', upright: 'မိခင်၊ ဖြူစင်သော၊ ကျယ်ဝန်း', reversed: 'မှီခို၊ ဖိနှိပ်'},
  {id: 4, en: 'The Emperor', my: 'ဘုရင်ကြီး', upright: 'အာဏာ၊ ခေါင်းဆောင်၊ တည်ငြိမ်', reversed: 'အာဏာမူး၊ ဖိနှိပ်ခြင်း'},
  {id: 5, en: 'The Hierophant', my: 'ဗြာဟ္မဏ်ဆရာကြီး', upright: 'ရိုးရာ၊ ပညာပေး၊ လိုက်နာ', reversed: 'ထောင်လွှား၊ တီထွင်ဆန့်ကျင်'},
  {id: 6, en: 'The Lovers', my: 'ချစ်သူများ', upright: 'အချစ်၊ ရွေးချယ်၊ ပေါင်းစည်း', reversed: 'ပြိုကွဲ၊ မညီ'},
  {id: 7, en: 'The Chariot', my: 'ရထား', upright: 'အောင်မြင်၊ ထက်မြက်၊ ထိန်းချုပ်', reversed: 'ရှုံးနိမ့်၊ မတည်ငြိမ်'},
  {id: 8, en: 'Strength', my: 'ခွန်အား', upright: 'ရဲရင့်၊ သည်းခံ၊ ဆန့်ကျင်ဘက်ကိုယူ', reversed: 'အားနည်း၊ စိတ်ဓာတ်ကျ'},
  {id: 9, en: 'The Hermit', my: 'တောရဆရာ', upright: 'တစ်ကိုယ်တည်း၊ ပညာရှာ၊ အတွင်းဆင်ခြင်', reversed: 'အဖွဲ့အစည်းကင်း၊ ဆက်ဆံရေးရှုံး'},
  {id: 10, en: 'Wheel of Fortune', my: 'ကံကြမ္မာလက္ခဏာ', upright: 'ကံကောင်း၊ ပြောင်းလဲခြင်း၊ လှည့်စား', reversed: 'ကံဆိုး၊ အကျိုးပြန်'},
  {id: 11, en: 'Justice', my: 'တရားမျှတမှု', upright: 'တရားမျှတ၊ တရားသဖြင့်၊ တည်ကြည်', reversed: 'မတရား၊ တရားမဲ့'},
  {id: 12, en: 'The Hanged Man', my: 'ကြိုးစင်တက်သူ', upright: 'အပန်းဖြေ၊ အမြင်သစ်၊ စွန့်လွှတ်', reversed: 'ရပ်တန့်၊ အချိန်ကုန်'},
  {id: 13, en: 'Death', my: 'သေခြင်း', upright: 'ပြောင်းလဲခြင်း၊ အဆုံးသတ်၊ အသစ်ပြန်စ', reversed: 'တိုးတက်မှုရပ်၊ အဟန့်အတား'},
  {id: 14, en: 'Temperance', my: 'အမျှတ', upright: 'ချိန်ခွင်လျှာ၊ သည်းခံ၊ ပေါင်းစပ်', reversed: 'မတူညီ၊ လိုက်မရ'},
  {id: 15, en: 'The Devil', my: 'မကောင်းဆိုးဝါး', upright: 'အမူးအကြွေ၊ ဖြစ်မြောက်မှု၊ ဆုပ်ကိုင်', reversed: 'လွတ်မြောက်၊ လွှတ်ပစ်'},
  {id: 16, en: 'The Tower', my: 'မျှော်စင်', upright: 'ရုတ်တရက်ပြောင်းလဲ၊ ဖောက်ပြန်၊ ထိတ်လန့်', reversed: 'ရှောင်လွှဲ၊ အကျိုးသက်သာ'},
  {id: 17, en: 'The Star', my: 'ကြယ်', upright: 'မျှော်လင့်၊ ယုံကြည်၊ ပြန်လည်နာလန်ထူ', reversed: 'မျှော်လင့်ချက်ကင်း၊ စိတ်ပျက်'},
  {id: 18, en: 'The Moon', my: 'လ', upright: 'စိတ်ကူးယဉ်၊ လျှို့ဝှက်၊ မတည်ငြိမ်', reversed: 'ရှင်းလင်း၊ လွှတ်ပစ်'},
  {id: 19, en: 'The Sun', my: 'နေ', upright: 'ပျော်ရွှင်၊ အောင်မြင်၊ တက်ကြွ', reversed: 'ယာယီမှောင်၊ အလင်းနည်း'},
  {id: 20, en: 'Judgement', my: 'တရားစီရင်ခြင်း', upright: 'နိုးထ၊ ဆုံးဖြတ်၊ ပြန်လည်သုံးသပ်', reversed: 'ငြင်းဆန်၊ အပြစ်တင်'},
  {id: 21, en: 'The World', my: 'ကမ္ဘာကြီး', upright: 'ပြည့်စုံ၊ အောင်မြင်၊ နိဂုံးချုပ်', reversed: 'မပြီးမြောက်၊ အဟန့်အတား'}
]

/** Minor Arcana meaning templates per suit + rank. */
const MINOR_MEANINGS = {
  wands: {
    element: 'Fire — စိတ်အား၊ ဆန္ဒ၊ လုပ်ငန်း',
    court: {
      11: 'လေယာဉ်: စူးစမ်း၊ စိတ်အားသစ်',
      12: 'မြင်းသူရ: စွန့်လွှတ်၊ ရဲရင့်',
      13: 'ဘုရင်မ: တက်ကြွ၊ ချစ်ခင်',
      14: 'ဘုရင်: ခေါင်းဆောင်၊ မြင်သမျှ'
    },
    number: (n) => `Wands ${n}: စိတ်အားနှင့် လုပ်ငန်း အဆင့်အတန်း ${n}`
  },
  cups: {
    element: 'Water — ခံစားချက်၊ အချစ်၊ ဆက်ဆံရေး',
    court: {
      11: 'လေယာဉ်: စိတ်ကူးယဉ်၊ ခံစား',
      12: 'မြင်းသူရ: ကတိကဝန်း၊ ချစ်ခင်',
      13: 'ဘုရင်မ: သိမ်မွေ့၊ စိတ်ရှည်',
      14: 'ဘုရင်: စည်းကမ်းရှိ၊ ချစ်ခင်'
    },
    number: (n) => `Cups ${n}: ခံစားချက်နှင့် ဆက်ဆံရေး အဆင့် ${n}`
  },
  swords: {
    element: 'Air — တွေးခေါ်၊ ဆင်ခြင်၊ ပဋိပက္ခ',
    court: {
      11: 'လေယာဉ်: ထက်မြက်၊ စုံစမ်း',
      12: 'မြင်းသူရ: ပြောင်းလဲ၊ ရဲရင့်',
      13: 'ဘုရင်မ: တိကျ၊ ပွင့်လင်း',
      14: 'ဘုရင်: တရားမျှတ၊ ဆုံးဖြတ်'
    },
    number: (n) => `Swords ${n}: တွေးခေါ်မှုနှင့် ပဋိပက္ခ အဆင့် ${n}`
  },
  pentacles: {
    element: 'Earth — ငွေကြေး၊ အလုပ်၊ အခြေခံ',
    court: {
      11: 'လေယာဉ်: သင်ယူ၊ စတင်',
      12: 'မြင်းသူရ: ခိုင်ခံ့၊ တိုးတက်',
      13: 'ဘုရင်မ: ဖြူစင်၊ ပံ့ပိုး',
      14: 'ဘုရင်: ချမ်းသာ၊ တည်ငြိမ်'
    },
    number: (n) => `Pentacles ${n}: ငွေကြေးနှင့် အခြေခံ အဆင့် ${n}`
  }
}

/** Build the full 78-card deck. */
export const buildDeck = () => {
  const deck = []
  MAJOR_ARCANA.forEach((card) => {
    deck.push({
      id: `major-${card.id}`,
      arcana: 'major',
      en: card.en,
      my: card.my,
      number: card.id,
      upright: card.upright,
      reversed: card.reversed
    })
  })
  Object.entries(SUITS).forEach(([suitKey, suit]) => {
    for (let rank = 1; rank <= 14; rank += 1) {
      const rankName = RANK_NAMES[rank]
      const meaning = MINOR_MEANINGS[suitKey]
      const isCourt = rank >= 11
      const text = isCourt
        ? meaning.court[rank]
        : meaning.number(rank)
      deck.push({
        id: `${suitKey}-${rank}`,
        arcana: 'minor',
        suit: suitKey,
        suitEn: suit.en,
        suitMy: suit.my,
        element: suit.element,
        en: `${rankName.en} of ${suit.en}`,
        my: `${suit.my} ${rankName.my}`,
        rank,
        rankEn: rankName.en,
        rankMy: rankName.my,
        upright: text,
        reversed: 'ပြောင်းပြန်: အဟန့်အတား၊ ရပ်တန့်၊ ပြိုကွဲ'
      })
    }
  })
  return deck
}

export const FULL_DECK = buildDeck()

export const getCardById = (id) => FULL_DECK.find((card) => card.id === id)
