import { useLocalSearchParams } from 'expo-router';
import { ReelsViewer } from '@/components/reels/ReelsViewer';

export default function ReelsTabScreen() {
  const params = useLocalSearchParams<{
    reelId?: string | string[];
    userId?: string | string[];
  }>();
  const reelId = Array.isArray(params.reelId) ? params.reelId[0] : params.reelId;
  const userId = Array.isArray(params.userId) ? params.userId[0] : params.userId;

  return <ReelsViewer mode="tab" initialReelId={reelId} initialUserId={userId} />;
}
