import {
  createContext,
  useContext,
  useState,
  useEffect,
} from "react";

const LanguageContext = createContext(null);

const translations = {
  en: {
    /* ---------- Navbar ---------- */
    language: "Language",
    marketplace: "AI Shopping Marketplace",
    searchPlaceholder: "Search Products...",
    search: "Search",
    wishlist: "Wishlist",
    myWishlist: "My wishlist",
    item: "item",
    items: "items",
    emptyWishlist: "Your wishlist is empty.",
    login: "Login",
    logout: "Logout",
    hi: "Hi",
    noImage: "No image",
    removeFromWishlist: "Remove {name} from wishlist",
    shoppingCart: "Shopping cart",
    loginGeneric: "Log in or sign up to continue.",
    wishlistLoginMessage: "Log in or sign up to see your wishlist.",
    cartLoginMessage: "Log in or sign up to view your cart.",

    /* ---------- Secondary navbar ---------- */
    aiAdvisor: "AI Advisor",
    browse: "Browse",
    compare: "Compare",
    becomeSeller: "Become Seller",
    support: "Support",
    sellerLoginMessage: "Log in or sign up to become a seller on BuyWise.",
    sellerSoon: "Seller page coming soon",

    /* ---------- Login / Signup ---------- */
    welcomeBack: "Welcome back",
    createYourAccount: "Create your account",
    loginSubtitle: "Log in to continue shopping on BuyWise.",
    signupSubtitle: "Sign up to save addresses and track orders.",
    name: "Name",
    email: "Email",
    password: "Password",
    passwordHint: "At least 8 characters.",
    pleaseWait: "Please wait...",
    signUp: "Sign up",
    logIn: "Log in",
    newToBuyWise: "New to BuyWise?",
    haveAccount: "Already have an account?",
    createAccountLink: "Create an account",
    close: "Close",
    phoneTab: "Phone",
    username: "Username",
    usernameAvailable: "{name} is available",
    usernameNotAvailable: "That username is not available.",
    mobileNumber: "Mobile number",
    sixDigitCode: "6-digit code",
    codeSent: "We sent a code to {phone}. It works for 5 minutes.",
    changeNumber: "Change number",
    verifyContinue: "Verify and continue",
    sendCode: "Send code",

    /* ---------- Product page ---------- */
    reviews: "Reviews",
    brand: "Brand",
    category: "Category",
    price: "Price",
    currentlyUnavailable: "Currently unavailable",
    addToCart: "Add to Cart",
    buyNow: "Buy Now",
    addToWishlist: "Add to Wishlist",
    inWishlist: "In Wishlist",
    quantity: "Quantity",
    decreaseQuantity: "Decrease quantity",
    increaseQuantity: "Increase quantity",
    setYourLocation: "Set your location",
    searchYourLocation: "Search your location",
    map: "Map",
    satellite: "Satellite",
    landmark: "Landmark",
    confirmLocation: "Confirm location",
    locationConfirmed: "Location confirmed",
    confirmLocationFirst: "Please confirm your delivery location first.",
    addressNotFound: "Address not found. Try a nearby area name.",
    searchFailed: "Search failed. Check your connection and try again.",
    loginToAddCart: "Log in or sign up to add items to your cart.",
    loginToBuy: "Log in or sign up to buy this product.",
    loginToWishlist: "Log in or sign up to save this to your wishlist.",
    orderAdded: "Order #{id} added to your cart",
    viewCart: "View cart",
    addedToWishlist: "Added to your wishlist",
    removedFromWishlist: "Removed from your wishlist",
    starsLabel: "{rating} out of 5 stars",
    couldNotPlaceOrder: "Could not place the order.",

    /* ---------- Description / Specifications / Reviews ---------- */
    description: "Description",
    descriptionDisclaimer:
      "The image provided here is only for reference purpose. Actual product packaging and materials may contain more and different information than what is shown on our app or website. We recommend that you do not rely solely on the information presented here and that you always read labels, warnings, and directions before using or consuming a product.",
    warrantySupport: "Warranty & Support",
    warrantyText:
      "Warranty coverage is subject to the applicable brand or manufacturer terms.",
    returnPolicy: "Return Policy",
    returnText:
      "Eligible products may be returned within 15 days, subject to BuyWise's applicable return conditions.",
    specifications: "Specifications",
    customerReviews: "Customer Reviews",
    noReviews: "No reviews available",

    /* ---------- Delivery popup ---------- */
    checkDelivery: "Check your delivery details",
    checkDeliverySub: "Make sure the location is correct before you continue.",
    change: "Change",
    receiverName: "Receiver's name",
    phoneNumber: "Phone number",
    saveAs: "Save as",
    home: "Home",
    office: "Office",
    other: "Other",
    customLabelPlaceholder: "e.g. Mom's house",
    customLabelAria: "Custom address label",
    changeLocation: "Change location",
    confirmContinue: "Confirm & continue",
    saving: "Saving...",
    couldNotSaveAddress: "Could not save address.",

    /* ---------- Cart page ---------- */
    yourCart: "Your cart",
    cartEmpty:
      "Your cart is empty. Orders you place with Buy Now wait here until you check out.",
    cartEmptyTitle: "Your cart is empty",
    cartEmptyHint: "Orders you place with Buy Now wait here until you check out.",
    browseProducts: "Browse products",
    myOrders: "My orders",
    orderNumber: "Order #{id}",
    orderReceipt: "Order receipt",
    itemsLabel: "Items",
    deliverTo: "Deliver to",
    inCart: "In cart",
    confirmed: "Confirmed",
    cancelled: "Cancelled",
    total: "Total",
    checkout: "Checkout",
    cancelOrder: "Cancel order",
    yesCancel: "Yes, cancel",
    keep: "Keep",
    paymentCod: "Payment: cash on delivery ({status})",
    paymentPending: "Payment: pending",
    status_pending: "pending",
    status_paid: "paid",
    ordersWaitingOne: "1 order waiting",
    ordersWaitingMany: "{count} orders waiting",
    signInToSeeCart: "Sign in to see your cart.",
    signInCartSub: "Your orders and delivery details are saved to your account.",
    signIn: "Sign In",
    loading: "Loading...",
    orderConfirmedToast: "Order #{id} confirmed. Pay on delivery.",
    orderCancelledToast: "Order #{id} cancelled.",

    /* ---------- Payment page ---------- */
    signInToPay: "Sign in to continue to payment.",
    loginToPay: "Log in to pay for your order.",
    notWaiting: "This order is not waiting for payment",
    backToCart: "Back to cart",
    choosePay: "Choose how to pay",
    codTitle: "Cash on delivery",
    codDesc: "Pay in cash when your order arrives.",
    onlineTitle: "Pay online",
    onlineDescOn: "Pay now with eSewa or Khalti.",
    onlineDescSoon: "eSewa and Khalti are coming soon.",
    orderSummary: "Order summary",
    confirmOrder: "Confirm order",
    payNow: "Pay now",

    /* ---------- Messages sent by the server ---------- */
    "Invalid email or password.": "Invalid email or password.",
  },

  ne: {
    /* ---------- Navbar ---------- */
    language: "भाषा",
    marketplace: "एआई किनमेल बजार",
    searchPlaceholder: "उत्पादन खोज्नुहोस्...",
    search: "खोज्नुहोस्",
    wishlist: "इच्छासूची",
    myWishlist: "मेरो इच्छासूची",
    item: "वस्तु",
    items: "वस्तुहरू",
    emptyWishlist: "तपाईंको इच्छासूची खाली छ।",
    login: "लगइन",
    logout: "लगआउट",
    hi: "नमस्ते",
    noImage: "तस्बिर छैन",
    removeFromWishlist: "{name} इच्छासूचीबाट हटाउनुहोस्",
    shoppingCart: "किनमेल कार्ट",
    loginGeneric: "जारी राख्न लगइन वा साइन अप गर्नुहोस्।",
    wishlistLoginMessage: "इच्छासूची हेर्न लगइन वा साइन अप गर्नुहोस्।",
    cartLoginMessage: "कार्ट हेर्न लगइन वा साइन अप गर्नुहोस्।",

    /* ---------- Secondary navbar ---------- */
    aiAdvisor: "एआई सल्लाहकार",
    browse: "ब्राउज गर्नुहोस्",
    compare: "तुलना गर्नुहोस्",
    becomeSeller: "विक्रेता बन्नुहोस्",
    support: "सहायता",
    sellerLoginMessage:
      "बायवाइजमा विक्रेता बन्न लगइन वा साइन अप गर्नुहोस्।",
    sellerSoon: "विक्रेता पृष्ठ छिट्टै आउँदैछ",

    /* ---------- Login / Signup ---------- */
    welcomeBack: "फेरि स्वागत छ",
    createYourAccount: "आफ्नो खाता बनाउनुहोस्",
    loginSubtitle: "बायवाइजमा किनमेल जारी राख्न लगइन गर्नुहोस्।",
    signupSubtitle:
      "ठेगाना सुरक्षित गर्न र अर्डर ट्र्याक गर्न साइन अप गर्नुहोस्।",
    name: "नाम",
    email: "इमेल",
    password: "पासवर्ड",
    passwordHint: "कम्तीमा ८ वटा अक्षर।",
    pleaseWait: "कृपया पर्खनुहोस्...",
    signUp: "साइन अप",
    logIn: "लगइन",
    newToBuyWise: "बायवाइजमा नयाँ हुनुहुन्छ?",
    haveAccount: "पहिले नै खाता छ?",
    createAccountLink: "खाता बनाउनुहोस्",
    close: "बन्द गर्नुहोस्",
    phoneTab: "फोन",
    username: "प्रयोगकर्ता नाम",
    usernameAvailable: "{name} उपलब्ध छ",
    usernameNotAvailable: "त्यो प्रयोगकर्ता नाम उपलब्ध छैन।",
    mobileNumber: "मोबाइल नम्बर",
    sixDigitCode: "६ अङ्कको कोड",
    codeSent: "हामीले {phone} मा कोड पठायौं। यो ५ मिनेटसम्म मान्य हुन्छ।",
    changeNumber: "नम्बर परिवर्तन गर्नुहोस्",
    verifyContinue: "प्रमाणित गरी अगाडि बढ्नुहोस्",
    sendCode: "कोड पठाउनुहोस्",

    /* ---------- Product page ---------- */
    reviews: "समीक्षाहरू",
    brand: "ब्रान्ड",
    category: "श्रेणी",
    price: "मूल्य",
    currentlyUnavailable: "हाल उपलब्ध छैन",
    addToCart: "कार्टमा हाल्नुहोस्",
    buyNow: "अहिले किन्नुहोस्",
    addToWishlist: "इच्छासूचीमा थप्नुहोस्",
    inWishlist: "इच्छासूचीमा छ",
    quantity: "परिमाण",
    decreaseQuantity: "परिमाण घटाउनुहोस्",
    increaseQuantity: "परिमाण बढाउनुहोस्",
    setYourLocation: "आफ्नो स्थान राख्नुहोस्",
    searchYourLocation: "आफ्नो स्थान खोज्नुहोस्",
    map: "नक्सा",
    satellite: "स्याटेलाइट",
    landmark: "चिनारी स्थल",
    confirmLocation: "स्थान पुष्टि गर्नुहोस्",
    locationConfirmed: "स्थान पुष्टि भयो",
    confirmLocationFirst: "कृपया पहिले आफ्नो डेलिभरी स्थान पुष्टि गर्नुहोस्।",
    addressNotFound: "ठेगाना भेटिएन। नजिकैको ठाउँको नाम प्रयोग गर्नुहोस्।",
    searchFailed: "खोजी असफल भयो। इन्टरनेट जाँच गरेर फेरि प्रयास गर्नुहोस्।",
    loginToAddCart: "कार्टमा सामान थप्न लगइन वा साइन अप गर्नुहोस्।",
    loginToBuy: "यो उत्पादन किन्न लगइन वा साइन अप गर्नुहोस्।",
    loginToWishlist:
      "यसलाई इच्छासूचीमा राख्न लगइन वा साइन अप गर्नुहोस्।",
    orderAdded: "अर्डर #{id} तपाईंको कार्टमा थपियो",
    viewCart: "कार्ट हेर्नुहोस्",
    addedToWishlist: "इच्छासूचीमा थपियो",
    removedFromWishlist: "इच्छासूचीबाट हटाइयो",
    starsLabel: "५ मध्ये {rating} तारा",
    couldNotPlaceOrder: "अर्डर राख्न सकिएन।",

    /* ---------- Description / Specifications / Reviews ---------- */
    description: "विवरण",
    descriptionDisclaimer:
      "यहाँ देखाइएको तस्बिर केवल सन्दर्भका लागि हो। उत्पादनको वास्तविक प्याकेजिङ र सामग्रीमा हाम्रो एप वा वेबसाइटमा देखाइएभन्दा बढी र फरक जानकारी हुन सक्छ। यहाँ प्रस्तुत जानकारीमा मात्र भर नपर्न र उत्पादन प्रयोग वा सेवन गर्नुअघि लेबल, चेतावनी र निर्देशन सधैं पढ्न हामी सिफारिस गर्छौं।",
    warrantySupport: "वारेन्टी र सहायता",
    warrantyText:
      "वारेन्टी सुविधा सम्बन्धित ब्रान्ड वा निर्माताका लागु हुने सर्तहरूमा निर्भर हुन्छ।",
    returnPolicy: "फिर्ता नीति",
    returnText:
      "योग्य उत्पादनहरू बायवाइजका लागु हुने फिर्ता सर्तहरूको अधीनमा रही १५ दिनभित्र फिर्ता गर्न सकिन्छ।",
    specifications: "विशिष्टताहरू",
    customerReviews: "ग्राहक समीक्षाहरू",
    noReviews: "कुनै समीक्षा उपलब्ध छैन",

    /* ---------- Delivery popup ---------- */
    checkDelivery: "आफ्नो डेलिभरी विवरण जाँच गर्नुहोस्",
    checkDeliverySub: "जारी राख्नु अघि स्थान सही छ भनी निश्चित गर्नुहोस्।",
    change: "परिवर्तन",
    receiverName: "प्राप्तकर्ताको नाम",
    phoneNumber: "फोन नम्बर",
    saveAs: "यसरी सुरक्षित गर्नुहोस्",
    home: "घर",
    office: "कार्यालय",
    other: "अन्य",
    customLabelPlaceholder: "जस्तै: आमाको घर",
    customLabelAria: "आफ्नै ठेगाना नाम",
    changeLocation: "स्थान परिवर्तन गर्नुहोस्",
    confirmContinue: "पुष्टि गरी अगाडि बढ्नुहोस्",
    saving: "सुरक्षित गर्दै...",
    couldNotSaveAddress: "ठेगाना सुरक्षित गर्न सकिएन।",

    /* ---------- Cart page ---------- */
    yourCart: "तपाईंको कार्ट",
    cartEmpty:
      "तपाईंको कार्ट खाली छ। अहिले किन्नुहोस् बाट गरेका अर्डरहरू चेकआउट नगरेसम्म यहाँ प्रतीक्षामा रहन्छन्।",
    cartEmptyTitle: "तपाईंको कार्ट खाली छ",
    cartEmptyHint:
      "अहिले किन्नुहोस् बाट गरेका अर्डरहरू चेकआउट नगरेसम्म यहाँ रहन्छन्।",
    browseProducts: "उत्पादनहरू हेर्नुहोस्",
    myOrders: "मेरा अर्डरहरू",
    orderNumber: "अर्डर #{id}",
    orderReceipt: "अर्डर रसिद",
    itemsLabel: "वस्तुहरू",
    deliverTo: "डेलिभरी गर्ने ठाउँ",
    inCart: "कार्टमा",
    confirmed: "पुष्टि भयो",
    cancelled: "रद्द गरियो",
    total: "जम्मा",
    checkout: "चेकआउट",
    cancelOrder: "अर्डर रद्द गर्नुहोस्",
    yesCancel: "हो, रद्द गर्नुहोस्",
    keep: "राख्नुहोस्",
    paymentCod: "भुक्तानी: डेलिभरीमा नगद ({status})",
    paymentPending: "भुक्तानी: बाँकी",
    status_pending: "बाँकी",
    status_paid: "तिरिसकिएको",
    ordersWaitingOne: "१ अर्डर पर्खँदै",
    ordersWaitingMany: "{count} अर्डर पर्खँदै",
    signInToSeeCart: "कार्ट हेर्न साइन इन गर्नुहोस्।",
    signInCartSub:
      "तपाईंका अर्डर र डेलिभरी विवरण तपाईंको खातामा सुरक्षित हुन्छन्।",
    signIn: "साइन इन",
    loading: "लोड हुँदैछ...",
    orderConfirmedToast: "अर्डर #{id} पुष्टि भयो। डेलिभरीमा भुक्तानी गर्नुहोस्।",
    orderCancelledToast: "अर्डर #{id} रद्द गरियो।",

    /* ---------- Payment page ---------- */
    signInToPay: "भुक्तानीमा जान साइन इन गर्नुहोस्।",
    loginToPay: "अर्डरको भुक्तानी गर्न लगइन गर्नुहोस्।",
    notWaiting: "यो अर्डर भुक्तानीको प्रतीक्षामा छैन",
    backToCart: "कार्टमा फर्कनुहोस्",
    choosePay: "भुक्तानी कसरी गर्ने छान्नुहोस्",
    codTitle: "डेलिभरीमा नगद",
    codDesc: "अर्डर आएपछि नगद तिर्नुहोस्।",
    onlineTitle: "अनलाइन भुक्तानी",
    onlineDescOn: "इसेवा वा खल्तीबाट अहिले तिर्नुहोस्।",
    onlineDescSoon: "इसेवा र खल्ती छिट्टै आउँदैछन्।",
    orderSummary: "अर्डर सारांश",
    confirmOrder: "अर्डर पुष्टि गर्नुहोस्",
    payNow: "अहिले तिर्नुहोस्",

    /* ---------- Messages sent by the server ---------- */
    "Invalid email or password.": "इमेल वा पासवर्ड मिलेन।",
    "Please enter your name.": "कृपया आफ्नो नाम राख्नुहोस्।",
    "Please enter a valid email.": "कृपया मान्य इमेल राख्नुहोस्।",
    "Password must be at least 8 characters.":
      "पासवर्ड कम्तीमा ८ वटा अक्षरको हुनुपर्छ।",
    "An account with this email already exists.":
      "यो इमेलको खाता पहिले नै छ।",
    "Please enter your email and password.":
      "कृपया इमेल र पासवर्ड राख्नुहोस्।",
    "A product is out of stock or no longer available.":
      "उत्पादन स्टकमा छैन वा अब उपलब्ध छैन।",
    "Please enter a valid phone number.":
      "कृपया मान्य फोन नम्बर राख्नुहोस्।",
    "Please enter the receiver's name.":
      "कृपया प्राप्तकर्ताको नाम राख्नुहोस्।",
    "Session expired. Please log in again.":
      "सत्र समाप्त भयो। कृपया फेरि लगइन गर्नुहोस्।",
  },
};

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => {
    const savedLanguage = localStorage.getItem("buywise-language");
    return savedLanguage === "ne" ? "ne" : "en";
  });

  const setLanguage = (nextLanguage) => {
    if (nextLanguage !== "en" && nextLanguage !== "ne") {
      return;
    }

    localStorage.setItem("buywise-language", nextLanguage);
    setLanguageState(nextLanguage);
  };

  // t("key") or t("key", { id: 5 }) which fills {id} in the text.
  // If a key is missing, the original text is shown instead.
  const t = (key, values) => {
    let text =
      translations[language][key] ?? translations.en[key] ?? key;

    if (values) {
      Object.entries(values).forEach(([name, value]) => {
        text = text.split(`{${name}}`).join(String(value));
      });
    }

    return text;
  };

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);

  if (!context) {
    throw new Error("useLanguage must be used inside LanguageProvider");
  }

  return context;
}