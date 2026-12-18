export const projectOrder = ['skillbridge', 'shopkart', 'tracker', 'finance'];

export const caseStudies = {
  skillbridge: {
    index: '01 / 04',
    category: 'Marketplace · In development',
    title: 'SkillBridge',
    subtitle: 'There’s always that one friend who teaches better than the teacher. The problem is, they aren’t everyone’s friend. I started building SkillBridge to help people find someone like them.',
    stack: ['React', 'Node.js', 'Express', 'MongoDB', 'Mongoose', 'JWT'],
    link: { label: 'Try SkillBridge', href: 'https://skillbridgepeers.vercel.app/' },
    sections: [
      {
        heading: 'Skill discovery',
        body: 'I kept teaching offers and learning requests in a single Mongoose Post model, with a type field to tell them apart. Both use the same search endpoint. It checks the title, subject, description and location with a case-insensitive regex, and lets users filter by pricing type and lesson mode.',
      },
      {
        heading: 'Authentication',
        body: 'When someone logs in, Express sends a JWT in an HttpOnly cookie. On a page refresh, React calls the current-user endpoint to restore the session. I use authentication middleware on routes that need a signed-in user, such as editing a profile, creating a listing or replying to a request.',
      },
      {
        heading: 'Accepting a request',
        body: 'A pending request can be accepted or declined by its recipient, or cancelled by its sender. Acceptance of a listing request also has to close that listing and decline competing requests. I put those updates in one MongoDB transaction and use partial unique indexes to prevent duplicate pending requests.',
      },
      {
        heading: 'Messaging and session tracking',
        body: 'For chat, I went with REST endpoints and polling. The frontend skips polling while the tab is hidden. Lesson confirmations and ratings have their own TeachingSession model, so each session has a separate status and the learner can rate a completed lesson.',
      },
    ],
  },
  shopkart: {
    index: '02 / 04',
    category: 'E-commerce',
    title: 'ShopKart',
    subtitle: 'Product discovery, account-based carts and checkout built with the MERN stack.',
    stack: ['React', 'Node.js', 'Express', 'MongoDB', 'Mongoose'],
    link: { label: 'Source code', href: 'https://github.com/Prithviiraj-7/Shop_Kart' },
    sections: [
      {
        heading: 'Product search',
        body: 'When a shopper enters a keyword, picks a category or changes the sort order, React sends those choices as query parameters. Express builds the MongoDB query, matching names and descriptions with a case-insensitive regex. Results can be sorted by price, name or creation date.',
      },
      {
        heading: 'Cart and wishlist',
        body: 'I store each cart item as a product ID and quantity on the customer document. Wishlist entries store product references too. I use CartContext in React so any page can access the cart. Adding or removing an item updates that context with the cart returned by the API.',
      },
      {
        heading: 'Stock validation',
        body: 'A shopper could request more units than a product has in stock, so I check the available quantity on the backend during cart updates. The API rejects the change if it exceeds stock. The cart routes also identify the signed-in customer before reading or changing their cart.',
      },
      {
        heading: 'Order creation',
        body: 'At checkout, Express reads the products again to check stock and calculate a total using the current prices and quantities. I save the product name and unit price with the order because those values belong to that purchase, even if the catalog gets edited later.',
      },
    ],
  },
  tracker: {
    index: '03 / 04',
    category: 'Productivity',
    title: 'Study & Dev Tracker',
    subtitle: 'Study logs, project progress and saved resources backed by React and Firebase.',
    stack: ['React', 'Firebase Auth', 'Firestore'],
    link: { label: 'Source code', href: 'https://github.com/Prithviiraj-7/React-StudyDevTracker' },
    sections: [
      {
        heading: 'Firestore data model',
        body: 'In Firestore, each user gets separate subcollections for learning logs, projects and resources. I wrote shared CRUD functions that take a user ID and a collection name, which means I can use the same functions across all three features.',
      },
      {
        heading: 'Authentication and app state',
        body: 'Firebase Authentication handles the account flow. Once a user signs in, AppContext loads their three collections in parallel with Promise.all. Pages read from this shared state, and signing out clears the data so the next user starts with their own workspace.',
      },
      {
        heading: 'Study streak calculation',
        body: 'Someone can log three study sessions in a day, but that should count as one day in their streak. I collect the log dates in a Set, then count consecutive days backwards from today or yesterday. A pass through the sorted dates works out their longest streak.',
      },
      {
        heading: 'Weekly progress',
        body: 'Weekly progress comes from adding up the logged hours for the current week. I group those hours by day and topic for the charts. The user’s weekly hour goal lives in localStorage and is compared with the calculated total.',
      },
    ],
  },
  finance: {
    index: '04 / 04',
    category: 'Personal finance',
    title: 'Personal Finance Dashboard',
    subtitle: 'Transaction tracking, monthly budgets and charts calculated from a shared transaction list.',
    stack: ['React', 'Vite', 'Recharts', 'Axios', 'REST API'],
    link: { label: 'Source code', href: 'https://github.com/Prithviiraj-7/react-Finance-Dash' },
    sections: [
      {
        heading: 'Transaction state',
        body: 'I have one FinanceContext for the transaction list and budget. Every new record gets a UUID, which lets me edit or delete individual transactions by ID. Both the records and budget are saved to localStorage, so they survive a page refresh.',
      },
      {
        heading: 'Analytics',
        body: 'I calculate income, expenses, net balance, category spending and the last six months of totals in a useTransactions hook. The results are memoized with useMemo and passed to Recharts. Whenever a transaction changes, the charts and totals are derived from the updated list.',
      },
      {
        heading: 'Budget calculation',
        body: 'To work out how much of this month’s budget is left, useBudget filters the expense transactions by month and year. It then calculates total and per-category spending, remaining balance and percentage used. A negative remaining balance flags an exceeded budget.',
      },
      {
        heading: 'Exchange-rate API',
        body: 'I kept exchange-rate fetching in a useCurrency hook. It calls a REST API through Axios using INR as the base currency, exposes loading and error states, and includes a helper to convert an amount at the fetched rate. The dashboard shows the USD and EUR rates.',
      },
    ],
  },
};
