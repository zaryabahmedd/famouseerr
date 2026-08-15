// Loads the profile of the rider assigned to a delivery. The delivery row only
// carries `rider_id`; this resolves it to the rider's name, photo and vehicle
// from the `riders` table so the tracking/chat/call screens can show real data.
import { useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

export type Rider = {
  id: string;
  full_name: string | null;
  phone_number: string | null;
  avatar_url: string | null;
  vehicle_type: string | null;
  vehicle_model: string | null;
};

export function useRider(riderId: string | null | undefined) {
  const [rider, setRider] = useState<Rider | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!riderId) {
      setRider(null);
      return;
    }

    let active = true;
    setLoading(true);

    supabase
      .from('riders')
      .select('id, full_name, phone_number, avatar_url, vehicle_type, vehicle_model')
      .eq('id', riderId)
      .maybeSingle()
      .then(({ data }) => {
        if (!active) return;
        setRider(data ?? null);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [riderId]);

  return { rider, loading };
}

/** Display name for a rider, with a neutral placeholder while it loads. */
export function riderDisplayName(rider: Rider | null): string {
  return rider?.full_name?.trim() || 'Your rider';
}

/** "Electric Bike · Model" style summary, omitting whichever part is missing. */
export function riderVehicleLabel(rider: Rider | null): string {
  const parts = [rider?.vehicle_type, rider?.vehicle_model]
    .map((p) => p?.trim())
    .filter((p): p is string => !!p);
  return parts.join(' · ');
}
