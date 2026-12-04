import { useCallback, useEffect, useState } from "react";
import { fetchMinecraftVersions } from "./api/instances";
import { instanceErrorMessage } from "./utils";

export function useMinecraftVersions() {
  const [versions, setVersions] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      setVersions(await fetchMinecraftVersions());
    } catch (loadError) {
      setError(instanceErrorMessage(loadError));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { versions, isLoading, error, reload };
}
