import { createClient, getAppRole } from '@/lib/supabase/server';
import HomeShowcase, { type HomeMenuItem } from '@/components/home-showcase';

export const dynamic = 'force-dynamic';

function currentIstHHMM(): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());
}

export default async function HomePage() {
  const supabase = await createClient();

  const [menuRes, settingsRes, role] = await Promise.all([
    supabase
      .from('menu_items')
      .select(
        'id,code,name,portion,description,image_url,price,station,service_type,is_available,evening_only,sort_order',
      )
      .eq('is_active', true)
      .order('sort_order')
      .order('id'),
    supabase.from('app_settings').select('key,value').eq('is_public', true),
    getAppRole(),
  ]);

  let shopName = 'Bite Rushh Cafe';
  let eveningStart = '17:00';
  let eveningEnd = '22:00';

  for (const row of settingsRes.data ?? []) {
    if (row.key === 'shop_name' && row.value) shopName = row.value;
    if (row.key === 'evening_start' && row.value) eveningStart = row.value;
    if (row.key === 'evening_end' && row.value) eveningEnd = row.value;
  }

  return (
    <HomeShowcase
      items={(menuRes.data ?? []) as HomeMenuItem[]}
      shopName={shopName}
      eveningStart={eveningStart}
      eveningEnd={eveningEnd}
      nowHHMM={currentIstHHMM()}
      isOwner={role === 'owner'}
    />
  );
}
