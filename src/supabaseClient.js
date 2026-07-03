import { createClient } from '@supabase/supabase-js'

// Vite 환경변수(.env). 값이 없으면 supabase = null → 오프라인처럼 동작(게임은 그대로 됨).
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = url && key ? createClient(url, key) : null

// 누적 오렌지 수확량을 담는 단일 글로벌 행 (public.item.applie_count)
const ITEM_ID = 1

// 저장된 누적 수확량 조회. 실패하면 null (호출부가 초기값을 유지하도록).
export async function fetchHarvest() {
  if (!supabase) return null
  const { data, error } = await supabase
    .from('item')
    .select('applie_count')
    .eq('id', ITEM_ID)
    .maybeSingle()
  if (error) {
    console.warn('[supabase] 수확량 조회 실패:', error.message)
    return null
  }
  return data?.applie_count ?? 0
}

// 누적 수확량 저장(upsert). 네트워크 실패해도 게임 진행엔 영향 없게 조용히 경고만.
export async function saveHarvest(count) {
  if (!supabase) return
  const { error } = await supabase
    .from('item')
    .upsert({ id: ITEM_ID, applie_count: count }, { onConflict: 'id' })
  if (error) console.warn('[supabase] 수확량 저장 실패:', error.message)
}
