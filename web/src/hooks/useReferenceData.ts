import { beansApi, methodsApi } from '../api';
import { useRequest } from './useRequest';

export const useMethods = () => useRequest('methods', (signal) => methodsApi.list({ signal }));

export const useAllBeans = (enabled = true) =>
  useRequest(enabled ? 'beans:all' : null, (signal) => beansApi.list({ page: 1, limit: 100 }, { signal }));
