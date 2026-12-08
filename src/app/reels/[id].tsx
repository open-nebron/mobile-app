import { useLocalSearchParams } from 'expo-router';
import { ReelsViewer } from '@/components/reels/ReelsViewer';

export default function ReelDetailScreen() {
  const params = useLocalSearchParams<{
    id?: string | string[];
    userId?: string | string[];
  }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const userId = Array.isArray(params.userId) ? params.userId[0] : params.userId;

  return <ReelsViewer mode="detail" initialReelId={id} initialUserId={userId} />;
}
