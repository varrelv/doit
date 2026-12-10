// Navigation map shared by the sidebar, Profile and "Everything" screens.
export const NAV = [
  { group: 'Overview', items: [
    { to: '/', label: 'Home', icon: 'home' }, { to: '/activity', label: 'Activity', icon: 'activity' }, { to: '/calendar', label: 'Calendar', icon: 'calendar' },
    { to: '/insights', label: 'Insights', icon: 'insights' }, { to: '/networth', label: 'Net worth', icon: 'coins' } ] },
  { group: 'Money', items: [
    { to: '/accounts', label: 'Accounts', icon: 'bank' }, { to: '/income', label: 'Income sources', icon: 'wallet' }, { to: '/business', label: 'Side business', icon: 'store' } ] },
  { group: 'Plan', items: [
    { to: '/plans', label: 'Pocket Plans', icon: 'layers' }, { to: '/goals', label: 'Goals', icon: 'target' }, { to: '/wishlist', label: 'Wishlist', icon: 'wish' }, { to: '/travel', label: 'Travel mode', icon: 'plane' } ] },
  { group: 'Commitments', items: [
    { to: '/cards', label: 'Cards & instalments', icon: 'card' }, { to: '/subscriptions', label: 'Subscriptions', icon: 'repeat' },
    { to: '/loans', label: 'Loans & lending', icon: 'users' }, { to: '/reimbursements', label: 'Reimbursements', icon: 'briefcase' } ] },
  { group: 'Capture & import', items: [
    { to: '/capture', label: 'Pocket Capture', icon: 'scan' }, { to: '/inbox', label: 'Receipt inbox', icon: 'inbox' }, { to: '/import', label: 'Statement import', icon: 'file' }, { to: '/reconcile', label: 'Reconcile', icon: 'check' } ] },
  { group: 'You', items: [
    { to: '/profile', label: 'Profile', icon: 'user' }, { to: '/devices', label: 'Devices & sync', icon: 'sync' }, { to: '/settings', label: 'Settings', icon: 'settings' } ] },
];
