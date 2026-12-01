import { Link } from "react-router-dom";
import { Banner, useLoad } from "../ui";
import { getMe } from "../api/auth";

/*
  Licence banner (onboarding 10.6): shown when GET /api/me says
  licenceExpiresInDays is 45 or less. null means no documents yet.
*/
export default function LicenceBanner() {
  const me = useLoad(getMe, []);
  const days = me.data?.licenceExpiresInDays;
  if (!me.data || days === undefined) return null;

  const update = (
    <Link className="link-button" to="/captain/documents">
      Update documents
    </Link>
  );

  if (days === null) {
    return (
      <Banner tone="info" title="Add your driving documents" action={update}>
        The head needs your CNIC and licence before you can be given trips.
      </Banner>
    );
  }
  if (days < 0) {
    return (
      <Banner tone="danger" title="Your driving licence has expired" action={update}>
        Renew it and enter the new expiry date. You can’t be given trips until then.
      </Banner>
    );
  }
  if (days <= 45) {
    return (
      <Banner tone="warning" title={days === 0 ? "Your driving licence expires today" : `Your driving licence expires in ${days} ${days === 1 ? "day" : "days"}`} action={update}>
        Renew it soon and update the expiry date here.
      </Banner>
    );
  }
  return null;
}
