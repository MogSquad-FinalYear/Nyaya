import { useMemo } from "react";
import { useSettings } from "../settings";
import { makeCourtApi } from "./api";

export function useCourtApi() {
  const { settings } = useSettings();
  return useMemo(() => makeCourtApi(settings.court), [settings.court]);
}
