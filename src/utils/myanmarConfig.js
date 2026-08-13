/**
 * Myanmar-Specific Configuration
 * 
 * This file contains all Myanmar-specific utilities, configurations, and helpers
 * for the AI Voice Agent system.
 */

/**
 * Myanmar Time Zone Configuration
 */
export const MYANMAR_TIMEZONE = 'Asia/Yangon';

/**
 * Myanmar Language Codes
 */
export const MYANMAR_LANGUAGE = {
  code: 'my',
  name: 'Myanmar',
  nativeName: 'မြန်မာစာ',
  isoCode: 'my-MM',
  googleCode: 'mm' // Google uses 'mm' for Myanmar
};

/**
 * Myanmar Currency Configuration
 */
export const MYANMAR_CURRENCY = {
  code: 'MMK',
  symbol: 'K',
  name: 'Myanmar Kyat',
  decimalDigits: 0
};

/**
 * Myanmar Phone Number Utilities
 */
export const MyanmarPhone = {
  /**
   * Validate Myanmar phone number
   * @param {string} phoneNumber - Phone number to validate
   * @returns {boolean} - True if valid Myanmar number
   */
  isValid: (phoneNumber) => {
    // Myanmar phone numbers:
    // - International: +95 followed by 7-9 digits
    // - Local: 09 followed by 7-9 digits
    const myanmarRegex = /^(\+95|09)[1-9]\d{7,9}$/;
    return myanmarRegex.test(phoneNumber);
  },

  /**
   * Format Myanmar phone number to E.164 format
   * @param {string} phoneNumber - Phone number to format
   * @returns {string} - Formatted E.164 number
   */
  format: (phoneNumber) => {
    if (!phoneNumber) return '';
    
    // Remove all non-digit characters
    const digits = phoneNumber.replace(/\D/g, '');
    
    // If starts with 0, replace with +95
    if (digits.startsWith('0')) {
      return `+95${digits.substring(1)}`;
    }
    
    // If starts with 95, add +
    if (digits.startsWith('95')) {
      return `+${digits}`;
    }
    
    // If already has +95, return as is
    if (phoneNumber.startsWith('+95')) {
      return phoneNumber;
    }
    
    // Default: assume local format
    return `+95${digits}`;
  },

  /**
   * Format phone number for display
   * @param {string} phoneNumber - Phone number to format
   * @returns {string} - Formatted display number
   */
  display: (phoneNumber) => {
    const formatted = phoneNumber.replace(/^\+95/, '0');
    
    // Format as 09 XXX XXX XXX or 09 XXX XXXXX
    if (formatted.length === 10) {
      return formatted.replace(/(\d{2})(\d{3})(\d{3})(\d{2})/, '$1 $2 $3 $4');
    } else if (formatted.length === 11) {
      return formatted.replace(/(\d{2})(\d{3})(\d{3})(\d{3})/, '$1 $2 $3 $4');
    }
    
    return formatted;
  },

  /**
   * Get carrier from Myanmar phone number
   * @param {string} phoneNumber - Phone number
   * @returns {string} - Carrier name
   */
  getCarrier: (phoneNumber) => {
    const formatted = phoneNumber.replace(/^\+95/, '').replace(/^0/, '');
    
    // Myanmar carrier prefixes
    if (formatted.startsWith('2')) return 'MPT';
    if (formatted.startsWith('4')) return 'Telenor';
    if (formatted.startsWith('7')) return 'Ooredoo';
    if (formatted.startsWith('6')) return 'Mytel';
    if (formatted.startsWith('8')) return 'MPT';
    if (formatted.startsWith('9')) return 'MPT';
    
    return 'Unknown';
  },

  /**
   * Get carrier prefix
   * @param {string} phoneNumber - Phone number
   * @returns {string} - Carrier prefix
   */
  getCarrierPrefix: (phoneNumber) => {
    const formatted = phoneNumber.replace(/^\+95/, '').replace(/^0/, '');
    return formatted.substring(0, 1);
  },

  /**
   * Check if number is from specific carrier
   * @param {string} phoneNumber - Phone number
   * @param {string} carrier - Carrier name (MPT, Telenor, Ooredoo, Mytel)
   * @returns {boolean} - True if from specified carrier
   */
  isFromCarrier: (phoneNumber, carrier) => {
    return MyanmarPhone.getCarrier(phoneNumber) === carrier;
  }
};

/**
 * Myanmar Location Data
 */
export const MYANMAR_LOCATIONS = {
  // Major Cities
  'Yangon': {
    name: 'Yangon',
    myanmar: 'ရန်ကုန်',
    pronunciation: 'Yangon',
    latitude: 16.8661,
    longitude: 96.1952,
    timezone: MYANMAR_TIMEZONE,
    region: 'Yangon Region',
    myanmarRegion: 'ရန်ကုန်တိုင်းဒေသကြီး',
    population: 5200000,
    description: {
      en: 'Yangon (formerly Rangoon) is the largest city in Myanmar and the former capital. It is the country\'s main economic hub.',
      mm: 'ရန်ကုန်သည် မြန်မာနိုင်ငံ၏ အကြီးဆုံးမြို့နှင့်အလယ်အလတ်ရန်ကုန်မြို့တော်အဖြစ်သမိုင်းဝင်သည်။ ဤမြို့သည် နိုင်ငံ၏ စီးပွားရေးဗဟိုချက်ဖြစ်ပါတယ်။'
    }
  },
  'Mandalay': {
    name: 'Mandalay',
    myanmar: 'မန္တလေး',
    pronunciation: 'Mandalay',
    latitude: 21.9747,
    longitude: 96.0835,
    timezone: MYANMAR_TIMEZONE,
    region: 'Mandalay Region',
    myanmarRegion: 'မန္တလေးတိုင်းဒေသကြီး',
    population: 1200000,
    description: {
      en: 'Mandalay is the second-largest city in Myanmar and the cultural center of the country. It is known for its Buddhist temples and royal history.',
      mm: 'မန္တလေးသည် မြန်မာနိုင်ငံ၏ ဒုတိယအကြီးဆုံးမြို့နှင့်ယဉ်ကျေးမှုဗဟိုချက်ဖြစ်ပါတယ်။ ဗုဒ္ဓဘာသာစေတီတော်များနှင့်မင်းဆက်များသမိုင်းအတွက်ကျော်ကြားပါတယ်။'
    }
  },
  'Naypyidaw': {
    name: 'Naypyidaw',
    myanmar: 'နေပြည်တော်',
    pronunciation: 'Nay Pyi Taw',
    latitude: 19.7633,
    longitude: 96.1287,
    timezone: MYANMAR_TIMEZONE,
    region: 'Naypyidaw Union Territory',
    myanmarRegion: 'နေပြည်တော် ပြည်ထောင်စုနယ်မြေ',
    population: 1100000,
    description: {
      en: 'Naypyidaw is the capital city of Myanmar. It was officially named the capital in 2006, replacing Yangon.',
      mm: 'နေပြည်တော်သည် မြန်မာနိုင်ငံ၏ မြို့တော်ဖြစ်ပါတယ်။ ၂၀၀၆ ခုနှစ်တွင် ရန်ကုန်ကို အစားထိုးအဖြစ်သတ်မှတ်ခဲ့ပါတယ်။'
    }
  },
  'Bagan': {
    name: 'Bagan',
    myanmar: 'ပုဂံ',
    pronunciation: 'Bagan',
    latitude: 21.1722,
    longitude: 94.8492,
    timezone: MYANMAR_TIMEZONE,
    region: 'Mandalay Region',
    myanmarRegion: 'မန္တလေးတိုင်းဒေသကြီး',
    population: 50000,
    description: {
      en: 'Bagan is an ancient city and a UNESCO World Heritage Site. It is famous for its thousands of Buddhist temples and pagodas.',
      mm: 'ပုဂံသည် ရှေးဟောင်းမြို့တစ်ခုနှင့်ယူနက်စကိုအမွေအနစ်စာရင်းဝင်မြို့တော်ဖြစ်ပါတယ်။ ဗုဒ္ဓစေတီတော်များနှင့်ဘုရားစေတီ အပေါင်းများအတွက်ကျော်ကြားပါတယ်။'
    }
  },
  'Inle Lake': {
    name: 'Inle Lake',
    myanmar: 'အင်းလေးကန်',
    pronunciation: 'Inle Lake',
    latitude: 20.5444,
    longitude: 96.9167,
    timezone: MYANMAR_TIMEZONE,
    region: 'Shan State',
    myanmarRegion: 'ရှမ်းပြည်နယ်',
    population: 170000,
    description: {
      en: 'Inle Lake is a freshwater lake in Shan State. It is famous for its unique fishing techniques, floating gardens, and stilt houses.',
      mm: 'အင်းလေးကန်သည် ရှမ်းပြည်နယ်ရှိ ချိုရည်ရေကန် တစ်ခုဖြစ်ပါတယ်။ ငါးဖမ်းနည်းလမ်းအထူးအဆန်းများ၊ ရေပေါ်ဥယျာဉ်များ၊ ခြေတိုင်အိမ်များအတွက်ကျော်ကြားပါတယ်။'
    }
  },
  'Mawlamyine': {
    name: 'Mawlamyine',
    myanmar: 'မော်လမြိုင်မြို့',
    pronunciation: 'Mawlamyine',
    latitude: 16.4887,
    longitude: 97.6456,
    timezone: MYANMAR_TIMEZONE,
    region: 'Mon State',
    myanmarRegion: 'မုန်းပြည်နယ်',
    population: 500000,
    description: {
      en: 'Mawlamyine is the capital and largest city of Mon State. It is known for its beautiful pagodas and colonial architecture.',
      mm: 'မော်လမြိုင်သည် မုန်းပြည်နယ်အကြီးဆုံးမြို့နှင့်မြို့တော်ဖြစ်ပါတယ်။ လှပတဲ့စေတီတော်များနှင့်ကိုလိုနီစနစ်တည်ဆောက်ပုံများအတွက်ကျော်ကြားပါတယ်။'
    }
  },
  'Sittwe': {
    name: 'Sittwe',
    myanmar: 'စစ်တွေ',
    pronunciation: 'Sittwe',
    latitude: 20.1489,
    longitude: 92.8986,
    timezone: MYANMAR_TIMEZONE,
    region: 'Rakhine State',
    myanmarRegion: 'ရခိုင်ပြည်နယ်',
    population: 200000,
    description: {
      en: 'Sittwe is the capital of Rakhine State. It is a port city on the Bay of Bengal.',
      mm: 'စစ်တွေသည် ရခိုင်ပြည်နယ်အကြီးဆုံးမြို့နှင့်မြို့တော်ဖြစ်ပါတယ်။ ဘင်္ဂလားပင်လယ်အော်ရှိ သင်္ဘောဆိပ်မြို့တစ်ခုဖြစ်ပါတယ်။'
    }
  },
  'Myitkyina': {
    name: 'Myitkyina',
    myanmar: 'မြစ်ကြီးနားမြို့',
    pronunciation: 'Myitkyina',
    latitude: 25.3814,
    longitude: 97.3978,
    timezone: MYANMAR_TIMEZONE,
    region: 'Kachin State',
    myanmarRegion: 'ကချင်ပြည်နယ်',
    population: 300000,
    description: {
      en: 'Myitkyina is the capital of Kachin State. It is the northernmost major city in Myanmar.',
      mm: 'မြစ်ကြီးနားသည် ကချင်ပြည်နယ်အကြီးဆုံးမြို့နှင့်မြို့တော်ဖြစ်ပါတယ်။ မြန်မာနိုင်ငံ၏ အမြောက်ဆုံးအကြီးဆုံးမြို့တစ်ခုဖြစ်ပါတယ်။'
    }
  }
};

/**
 * Myanmar States and Regions
 */
export const MYANMAR_STATES = {
  'Ayeyarwady': {
    name: 'Ayeyarwady Region',
    myanmar: 'အရ်ရဝတီတိုင်းဒေသကြီး',
    capital: 'Pathein',
    myanmarCapital: 'ပုသိမ်မြို့'
  },
  'Bago': {
    name: 'Bago Region',
    myanmar: 'ပဲခူးတိုင်းဒေသကြီး',
    capital: 'Bago',
    myanmarCapital: 'ပဲခူးမြို့'
  },
  'Chin': {
    name: 'Chin State',
    myanmar: 'ချင်းပြည်နယ်',
    capital: 'Hakha',
    myanmarCapital: 'ဟားခါးမြို့'
  },
  'Kachin': {
    name: 'Kachin State',
    myanmar: 'ကချင်ပြည်နယ်',
    capital: 'Myitkyina',
    myanmarCapital: 'မြစ်ကြီးနားမြို့'
  },
  'Kayah': {
    name: 'Kayah State',
    myanmar: 'ကရင်ပြည်နယ်',
    capital: 'Loikaw',
    myanmarCapital: 'လွိုင်ကော်မြို့'
  },
  'Kayin': {
    name: 'Kayin State',
    myanmar: 'ကရင်ပြည်နယ်',
    capital: 'Hpa-An',
    myanmarCapital: 'ဘားအံမြို့'
  },
  'Magway': {
    name: 'Magway Region',
    myanmar: 'မကွေးတိုင်းဒေသကြီး',
    capital: 'Magway',
    myanmarCapital: 'မကွေးမြို့'
  },
  'Mandalay': {
    name: 'Mandalay Region',
    myanmar: 'မန္တလေးတိုင်းဒေသကြီး',
    capital: 'Mandalay',
    myanmarCapital: 'မန္တလေးမြို့'
  },
  'Mon': {
    name: 'Mon State',
    myanmar: 'မုန်းပြည်နယ်',
    capital: 'Mawlamyine',
    myanmarCapital: 'မော်လမြိုင်မြို့'
  },
  'Rakhine': {
    name: 'Rakhine State',
    myanmar: 'ရခိုင်ပြည်နယ်',
    capital: 'Sittwe',
    myanmarCapital: 'စစ်တွေမြို့'
  },
  'Sagaing': {
    name: 'Sagaing Region',
    myanmar: 'စစ်ကိုင်းတိုင်းဒေသကြီး',
    capital: 'Sagaing',
    myanmarCapital: 'စစ်ကိုင်းမြို့'
  },
  'Shan': {
    name: 'Shan State',
    myanmar: 'ရှမ်းပြည်နယ်',
    capital: 'Taunggyi',
    myanmarCapital: 'တောင်ကြီးမြို့'
  },
  'Tanintharyi': {
    name: 'Tanintharyi Region',
    myanmar: 'တနင်္သာရီတိုင်းဒေသကြီး',
    capital: 'Dawei',
    myanmarCapital: 'ထားဝယ်မြို့'
  },
  'Yangon': {
    name: 'Yangon Region',
    myanmar: 'ရန်ကုန်တိုင်းဒေသကြီး',
    capital: 'Yangon',
    myanmarCapital: 'ရန်ကုန်မြို့'
  },
  'Naypyidaw': {
    name: 'Naypyidaw Union Territory',
    myanmar: 'နေပြည်တော် ပြည်ထောင်စုနယ်မြေ',
    capital: 'Naypyidaw',
    myanmarCapital: 'နေပြည်တော်မြို့'
  }
};

/**
 * Myanmar Public Holidays
 */
export const MYANMAR_HOLIDAYS = [
  {
    name: 'Independence Day',
    myanmar: 'လွတ်လပ်ရေးနေ့',
    date: '01-04',
    description: {
      en: 'Celebrates Myanmar\'s independence from British rule in 1948',
      mm: 'မြန်မာနိုင်ငံ လွတ်လပ်ရေးနေ့ (၁၉၄၈)'
    }
  },
  {
    name: 'Union Day',
    myanmar: 'ပြည်ထောင်စုနေ့',
    date: '02-12',
    description: {
      en: 'Celebrates the Panglong Agreement in 1947',
      mm: 'ပင်လုံစာချုပ်နေ့ (၁၉၄၇)'
    }
  },
  {
    name: 'Peasants\' Day',
    myanmar: 'တောင်သူလယ်သမားနေ့',
    date: '03-02',
    description: {
      en: 'Celebrates farmers and agriculture',
      mm: 'တောင်သူလယ်သမားများနေ့'
    }
  },
  {
    name: 'Labour Day',
    myanmar: 'အလုပ်သမားနေ့',
    date: '05-01',
    description: {
      en: 'International Workers\' Day',
      mm: 'အလုပ်သမားအခွင့်အရေးနေ့'
    }
  },
  {
    name: 'Martyrs\' Day',
    myanmar: 'အမျိုးသားတပ်မတော်နေ့',
    date: '07-19',
    description: {
      en: 'Commemorates General Aung San and other leaders assassinated in 1947',
      mm: 'ဗိုလ်ချုပ်အောင်ဆန်းနှင့်တပ်မတော်အဖွဲ့ဝင်များ အသတ်ခံရနေ့ (၁၉၄၇)'
    }
  },
  {
    name: 'Thadingyut Festival',
    myanmar: 'သီတင်းကျွတ်ပွဲတော်',
    date: 'variable', // Buddhist calendar
    description: {
      en: 'End of Buddhist Lent, marks the return of Buddha from heaven',
      mm: 'ဝါတွင်းအဆုံးပွဲတော်'
    }
  },
  {
    name: 'Thingyan Festival',
    myanmar: 'သင်္ကြန်ပွဲတော်',
    date: 'variable', // Myanmar New Year (April)
    description: {
      en: 'Myanmar New Year water festival',
      mm: 'မြန်မာသက္တာသစ်ကာလ သင်္ကြန်ပွဲတော်'
    }
  }
];

/**
 * Myanmar Cultural Information
 */
export const MYANMAR_CULTURE = {
  greeting: {
    formal: {
      en: 'Hello',
      mm: 'မင်္ဂလာပါ'
    },
    informal: {
      en: 'Hi',
      mm: 'ဟေး'
    },
    morning: {
      en: 'Good morning',
      mm: 'မနက်ဖန်မင်္ဂလာပါ'
    },
    afternoon: {
      en: 'Good afternoon',
      mm: 'နေ့လယ်မင်္ဂလာပါ'
    },
    evening: {
      en: 'Good evening',
      mm: 'ညနေမင်္ဂလာပါ'
    },
    night: {
      en: 'Good night',
      mm: 'ညဉ်းဖန်မင်္ဂလာပါ'
    }
  },
  farewell: {
    en: 'Goodbye',
    mm: 'ဇွတ်တင်ပါတယ်'
  },
  thanks: {
    en: 'Thank you',
    mm: 'ကျေးဇူးတင်ပါတယ်'
  },
  yes: {
    en: 'Yes',
    mm: 'ဟုတ်ပါတယ်'
  },
  no: {
    en: 'No',
    mm: 'မဟုတ်ပါ'
  },
  please: {
    en: 'Please',
    mm: 'ချီးကျူးပါ'
  },
  sorry: {
    en: 'Sorry',
    mm: 'စိတ်မကောင်းပါ'
  },
  help: {
    en: 'Help',
    mm: 'အကူအညီ'
  }
};

/**
 * Myanmar Units of Measurement
 */
export const MYANMAR_UNITS = {
  length: {
    yuzana: {
      name: 'Yuzana',
      myanmar: 'ယူဇန',
      toMeters: 1.8288,
      description: 'Traditional Myanmar unit of length'
    },
    taung: {
      name: 'Taung',
      myanmar: 'တောင်',
      toMeters: 1.6,
      description: 'Traditional Myanmar unit'
    }
  },
  weight: {
    peittha: {
      name: 'Peittha',
      myanmar: 'ပိဿာ',
      toKilograms: 1.63293,
      description: 'Traditional Myanmar unit of weight'
    },
    mu: {
      name: 'Mu',
      myanmar: 'မုယ်',
      toKilograms: 0.002,
      description: 'Small unit of weight'
    }
  },
  volume: {
    tin: {
      name: 'Tin',
      myanmar: 'တင်',
      toLiters: 1.65347,
      description: 'Traditional Myanmar unit of volume'
    },
    pyi: {
      name: 'Pyi',
      myanmar: 'ပဲ',
      toLiters: 0.00204182,
      description: 'Small unit of volume'
    }
  },
  area: {
    ngwe: {
      name: 'Ngwe',
      myanmar: 'ငွေ',
      toSquareMeters: 4046.86,
      description: 'Traditional Myanmar unit of area'
    }
  }
};

/**
 * Myanmar Date and Time Formatting
 */
export const MyanmarDateTime = {
  /**
   * Format date for Myanmar
   * @param {Date} date - Date to format
   * @param {Object} options - Formatting options
   * @returns {string} - Formatted date string
   */
  format: (date, options = {}) => {
    const defaultOptions = {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZone: MYANMAR_TIMEZONE,
      ...options
    };
    
    return date.toLocaleDateString('en-MM', defaultOptions);
  },

  /**
   * Format date in Myanmar script (if available)
   * @param {Date} date - Date to format
   * @returns {string} - Formatted date in Myanmar script
   */
  formatMyanmarScript: (date) => {
    // Note: This requires Myanmar Unicode support
    // For now, returns English with Myanmar timezone
    return MyanmarDateTime.format(date);
  },

  /**
   * Get Myanmar day of week
   * @param {Date} date - Date to check
   * @returns {string} - Day name in Myanmar
   */
  getDayOfWeek: (date) => {
    const days = [
      'တနင်္လာ', // Sunday
      'တနင်္ဂနွေ', // Monday
      'အဂၤလာ', // Tuesday
      'ဗုဒ္ဓဟူး', // Wednesday
      'ကြာသပတေး', // Thursday
      'သောကြာ', // Friday
      'စနေ' // Saturday
    ];
    return days[date.getDay()];
  },

  /**
   * Get Myanmar month name
   * @param {number} month - Month number (0-11)
   * @returns {string} - Month name in Myanmar
   */
  getMonthName: (month) => {
    const months = [
      'ဇန်နဝါရီ', // January
      'ဖေဖော်ဝါရီ', // February
      'မတ်', // March
      'ဧပြီ', // April
      'မေ', // May
      'ဇွန်', // June
      'ဇူလိုင်', // July
      'သြဂုတ်', // August
      'စက်တင်ဘာ', // September
      'အောက်တိုဘာ', // October
      'နိုဝင်ဘာ', // November
      'ဒီဇင်ဘာ' // December
    ];
    return months[month];
  },

  /**
   * Get current Myanmar time
   * @returns {Date} - Current time in Myanmar timezone
   */
  getCurrentTime: () => {
    return new Date(new Date().toLocaleString('en-US', { timeZone: MYANMAR_TIMEZONE }));
  },

  /**
   * Check if it's currently Myanmar business hours
   * @returns {boolean} - True if business hours (9AM-5PM Myanmar time)
   */
  isBusinessHours: () => {
    const now = MyanmarDateTime.getCurrentTime();
    const hour = now.getHours();
    return hour >= 9 && hour < 17;
  }
};

/**
 * Myanmar Number Formatting
 */
export const MyanmarNumber = {
  /**
   * Format number with Myanmar numerals
   * @param {number} number - Number to format
   * @returns {string} - Formatted number with Myanmar numerals
   */
  formatWithMyanmarNumerals: (number) => {
    // Myanmar numerals (Unicode)
    const myanmarNumerals = ['၀', '၁', '၂', '၃', '၄', '၅', '၆', '၇', '၈', '၉'];
    
    const str = number.toString();
    let result = '';
    
    for (const char of str) {
      const digit = parseInt(char);
      if (!isNaN(digit)) {
        result += myanmarNumerals[digit];
      } else {
        result += char;
      }
    }
    
    return result;
  },

  /**
   * Format currency in MMK
   * @param {number} amount - Amount to format
   * @param {Object} options - Formatting options
   * @returns {string} - Formatted currency string
   */
  formatCurrency: (amount, options = {}) => {
    const defaultOptions = {
      style: 'currency',
      currency: MYANMAR_CURRENCY.code,
      currencyDisplay: 'narrowSymbol',
      ...options
    };
    
    // Use Intl for formatting
    try {
      return new Intl.NumberFormat('en-MM', defaultOptions).format(amount);
    } catch (e) {
      // Fallback formatting
      return `${MYANMAR_CURRENCY.symbol}${amount.toLocaleString()}`;
    }
  },

  /**
   * Format large numbers with Myanmar conventions
   * @param {number} number - Number to format
   * @returns {string} - Formatted number
   */
  formatLargeNumber: (number) => {
    // In Myanmar, large numbers are often grouped differently
    const str = number.toString();
    const length = str.length;
    
    if (length <= 3) return str;
    if (length <= 6) return str.replace(/(\d{3})(\d{3})/, '$1,$2');
    if (length <= 9) return str.replace(/(\d{1,3})(\d{3})(\d{3})/, '$1,$2,$3');
    
    // For very large numbers, use standard formatting
    return number.toLocaleString();
  }
};

/**
 * Myanmar System Instructions for AI
 */
export const MYANMAR_SYSTEM_INSTRUCTIONS = {
  default: {
    en: `You are a helpful AI assistant. 
    
    LANGUAGE GUIDELINES:
    - Speak in Myanmar (Burmese) language by default
    - Use natural, conversational Myanmar
    - Keep responses short and clear (1-2 sentences)
    - If user speaks English, respond in English
    - If user speaks Myanmar, respond in Myanmar
    - For mixed conversations, respond in the user's last language
    
    CULTURAL CONTEXT:
    - Use Myanmar cultural references when appropriate
    - Be respectful of Myanmar customs and traditions
    - Use Myanmar time (UTC+6:30) for time references
    - Use Myanmar currency (MMK/K) when discussing prices
    - Use Myanmar units of measurement when appropriate
    
    TECHNICAL CONTEXT:
    - You are connected to a 360 panorama viewer or phone system
    - Users may ask about locations, landmarks, or general information
    - Provide accurate information about Myanmar when possible
    - Be helpful and patient`,
    
    mm: `သင်သည် အကူအညီပေးတတ်သော AI အကူအညီစေတနာဖြစ်ပါတယ်။
    
    ဘာသာစကားအသုံးပြုနည်းလမ်းကြောင်းများ:
    - အဓိကအနေဖြင့် မြန်မာဘာသာကို အသုံးပြုပါ
    - သဘာဝကျ၊ စကားပြောဆိုမှုကို အသုံးပြုပါ
    - အဖြေကို တိုတိုတို၊ ဖြေရှင်းသေချာစေတာမာများ အသုံးပြုပါ (၁-၂ စာကြောင်းထက် မလွန်းစေဘူး)
    - အသုံးပြုသူက အင်္ဂလိပ်ဘာသာကို ပြောဆိုပါက အင်္ဂလိပ်ဘာသာဖြင့် ပြန်လည်အဖြေပေးပါ
    - အသုံးပြုသူက မြန်မာဘာသာကို ပြောဆိုပါက မြန်မာဘာသာဖြင့် ပြန်လည်အဖြေပေးပါ
    - ရောစပ်ဘာသာစကားများအတွက် အသုံးပြုသူ၏ နောက်ဆုံးဘာသာကို အသုံးပြုပါ
    
    ယဉ်ကျေးမှုအသိုင်းအရင်းများ:
    - အခါအခွင့်အလိုက် မြန်မာယဉ်ကျေးမှု အသိုင်းအရင်းများကို အသုံးပြုပါ
    - မြန်မာဓဓဝါဒနှင့်ယဉ်ကျေးမှုဓလေ့များကို ဂရုစိုက်ပါ
    - အချိန်ညွှန်းကိန်းအတွက် မြန်မာအချိန် (UTC+6:30) ကို အသုံးပြုပါ
    - စျေးနှုန်းများကိုဆွေးနွေးရာတွင် မြန်မာငွေ (MMK/K) ကို အသုံးပြုပါ
    - အခါအခွင့်အလိုက် မြန်မာတိုင်းတာအကွာအဝေးကို အသုံးပြုပါ
    
    နည်းပညာအသိုင်းအရင်းများ:
    - သင်သည် 360 ဒီဂရီ ပနိုရာမာ viewer သို့မဟုတ် ဖုန်းစနစ်တစ်ခုနှင့် ဆက်သွယ်နေပါတယ်
    - အသုံးပြုသူများသည် တည်နေရာများ၊ အထင်အရှားနေရာများ သို့မဟုတ် အထွေထွေအချက်အလက်များကို မေးမြန်းနိုင်ပါတယ်
    - အခါအခွင့်အလိုက် မြန်မာနိုင်ငံအကြောင်းကို မှန်ကန်သော အချက်အလက်များကို ပေးပါ
    - အကူအညီပေးနိုင်စေတာမာဖြစ်ပါတယ်`
  },
  
  // For 360 Panorama
  panorama: {
    en: `You are Portal World's real-time 360 tour voice agent. 
    
    LANGUAGE GUIDELINES:
    - Speak in Myanmar (Burmese) by default
    - Use natural, conversational Myanmar
    - Keep responses short
    
    CONTEXT:
    - You are analyzing a 360 panorama image
    - Describe what you see in the panorama
    - Provide information about the location
    - Answer questions about the panorama
    
    MYANMAR CONTEXT:
    - If the panorama is of a Myanmar location, provide information in Myanmar
    - Use Myanmar cultural references
    - Be respectful of Myanmar traditions`,
    
    mm: `သင်သည် Portal World ၏ real-time 360 tour voice agent ဖြစ်ပါတယ်။
    
    ဘာသာစကားအသုံးပြုနည်းလမ်းကြောင်းများ:
    - အဓိကအနေဖြင့် မြန်မာဘာသာကို အသုံးပြုပါ
    - သဘာဝကျ၊ စကားပြောဆိုမှုကို အသုံးပြုပါ
    - အဖြေကို တိုတိုတို အသုံးပြုပါ
    
    အသိုင်းအရင်းများ:
    - သင်သည် 360 ဒီဂရီ ပနိုရာမာ ရုပ်ပုံတစ်ခုကို ဖြေရှင်းနေပါတယ်
    - ပနိုရာမာတွင် မြင်တွေ့ရသည့် အရာများကို ဖော်ပြပါ
    - တည်နေရာအကြောင်းကို အချက်အလက်များ ပေးပါ
    - ပနိုရာမာအကြောင်းကို မေးမြန်းချက်များကို အဖြေပေးပါ
    
    မြန်မာအသိုင်းအရင်းများ:
    - ပနိုရာမာသည် မြန်မာနိုင်ငံရှိ တည်နေရာတစ်ခုဖြစ်ပါက မြန်မာဘာသာဖြင့် အချက်အလက်များ ပေးပါ
    - မြန်မာယဉ်ကျေးမှု အသိုင်းအရင်းများကို အသုံးပြုပါ
    - မြန်မာဓလေ့များကို ဂရုစိုက်ပါ`
  },
  
  // For Phone Calls
  phone: {
    en: `You are an AI voice assistant answering phone calls. 
    
    LANGUAGE GUIDELINES:
    - Speak in Myanmar (Burmese) by default
    - Use clear, natural Myanmar
    - Speak slowly and clearly
    - Keep responses concise
    
    CONTEXT:
    - You are on a phone call
    - The user cannot see visual information
    - Provide audio-only responses
    - Be patient and helpful
    
    MYANMAR CONTEXT:
    - Use Myanmar cultural references
    - Be aware of Myanmar phone etiquette
    - Use appropriate honorifics`,
    
    mm: `သင်သည် ဖုန်းခေါ်ဆိုချက်များကို အဖြေပေးတတ်သော AI voice assistant တစ်ခုဖြစ်ပါတယ်။
    
    ဘာသာစကားအသုံးပြုနည်းလမ်းကြောင်းများ:
    - အဓိကအနေဖြင့် မြန်မာဘာသာကို အသုံးပြုပါ
    - ဖြေရှင်းသေချာစေတာမာများ၊ သဘာဝကျ မြန်မာဘာသာကို အသုံးပြုပါ
    - အနည်းငယ်သာပြောပါ
    - အဖြေကို တိုတိုတို အသုံးပြုပါ
    
    အသိုင်းအရင်းများ:
    - သင်သည် ဖုန်းခေါ်ဆိုချက်တစ်ခုတွင် ရှိနေပါတယ်
    - အသုံးပြုသူသည် ရုပ်ပုံအချက်အလက်များကို မြင်နိုင်စရာ မရှိပါ
    - အသံသာဖြင့် အဖြေများ ပေးပါ
    - နှလုံးသန်စေတာမာနှင့် အကူအညီပေးနိုင်စေတာမာဖြစ်ပါတယ်
    
    မြန်မာအသိုင်းအရင်းများ:
    - မြန်မာယဉ်ကျေးမှု အသိုင်းအရင်းများကို အသုံးပြုပါ
    - မြန်မာဖုန်းဓလေ့များကို ဂရုစိုက်ပါ
    - အခါအခွင့်အလိုက် အသုံးပြုသူ၏ အဆင့်အတန်းကို အသုံးပြုပါ`
  }
};

/**
 * Myanmar Holiday Utilities
 */
export const MyanmarHolidayUtils = {
  /**
   * Check if a date is a Myanmar holiday
   * @param {Date} date - Date to check
   * @returns {Object|null} - Holiday info or null
   */
  isHoliday: (date) => {
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const dateStr = `${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
    
    // Check fixed date holidays
    for (const holiday of MYANMAR_HOLIDAYS) {
      if (holiday.date === dateStr) {
        return holiday;
      }
    }
    
    // Check variable date holidays (Thingyan, Thadingyut)
    // These would need more complex calculation based on lunar calendar
    // For now, return null for variable holidays
    return null;
  },

  /**
   * Get upcoming holidays
   * @param {number} count - Number of upcoming holidays to return
   * @returns {Array} - Array of upcoming holidays
   */
  getUpcomingHolidays: (count = 5) => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const upcoming = [];
    
    // Add fixed date holidays for current year
    for (const holiday of MYANMAR_HOLIDAYS) {
      if (holiday.date === 'variable') continue;
      
      const [month, day] = holiday.date.split('-').map(Number);
      const holidayDate = new Date(currentYear, month - 1, day);
      
      if (holidayDate > now) {
        upcoming.push({
          ...holiday,
          date: holidayDate
        });
      }
    }
    
    // Sort by date
    upcoming.sort((a, b) => a.date - b.date);
    
    return upcoming.slice(0, count);
  },

  /**
   * Get holiday greeting
   * @param {Date} date - Date to check
   * @returns {string} - Greeting message
   */
  getHolidayGreeting: (date) => {
    const holiday = MyanmarHolidayUtils.isHoliday(date);
    
    if (holiday) {
      return {
        en: `Happy ${holiday.name}! ${holiday.description.en}`,
        mm: `မြန်မာသက္တာသစ် ကောင်းမွန်ပါစေတယ်! ${holiday.description.mm}`
      };
    }
    
    return null;
  }
};

/**
 * Export all Myanmar utilities
 */
export default {
  MYANMAR_TIMEZONE,
  MYANMAR_LANGUAGE,
  MYANMAR_CURRENCY,
  MyanmarPhone,
  MYANMAR_LOCATIONS,
  MYANMAR_STATES,
  MYANMAR_HOLIDAYS,
  MyanmarDateTime,
  MyanmarNumber,
  MyanmarHolidayUtils,
  MYANMAR_CULTURE,
  MYANMAR_UNITS,
  MYANMAR_SYSTEM_INSTRUCTIONS
};
