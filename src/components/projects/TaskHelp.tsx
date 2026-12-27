export default function TaskHelp() {
  return (
    <div className="space-y-2">
      <p>Try one command per message. Review changes before saving.</p>
      <ul className="space-y-1">
        <li>/task Call Pat tomorrow</li>
        <li>/task ! Return books by Friday</li>
        <li>/tasks today</li>
        <li>/tasks overdue</li>
        <li>/tasks next</li>
        <li>/tasks review</li>
        <li>/tasks week</li>
        <li>/tasks move Call Pat to Monday</li>
        <li>/tasks done Call Pat</li>
        <li>/tasks reopen Call Pat</li>
        <li>/tasks import</li>
      </ul>
      <p>
        Use full titles for changes. Dates are local. Weekdays mean the next
        occurrence, starting tomorrow. A leading ! marks priority.
      </p>
    </div>
  );
}
