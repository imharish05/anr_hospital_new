import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getSnapshot, loaderBus } from '../utils/loaderBus';
import UniversalLoader from '../components/UniversalLoader';

const LoaderContext = createContext({
  isLoading: false,
  isFetching: false,
  showLoader: () => {},
  hideLoader: () => {},
  withLoader: async (fn) => fn(),
});

export const LoaderProvider = ({ children }) => {
  const [state, setState] = useState(() => getSnapshot());

  useEffect(() => {
    return loaderBus.subscribe(setState);
  }, []);

  const showLoader = useCallback((message = 'Loading...') => {
    loaderBus.showBlocking(message);
  }, []);

  const hideLoader = useCallback(() => {
    loaderBus.hideBlocking();
  }, []);

  const withLoader = useCallback(async (fn, message = 'Loading...') => {
    loaderBus.showBlocking(message);
    try {
      return await fn();
    } finally {
      loaderBus.hideBlocking();
    }
  }, []);

  const value = useMemo(
    () => ({
      isLoading: state.isBlocking,
      isFetching: state.requestCount > 0,
      showLoader,
      hideLoader,
      withLoader,
    }),
    [state.isBlocking, state.requestCount, showLoader, hideLoader, withLoader]
  );

  return (
    <LoaderContext.Provider value={value}>
      <UniversalLoader
        isBarVisible={state.isBarVisible}
        isBlocking={state.isBlocking}
        message={state.blockingMessage}
      />
      {children}
    </LoaderContext.Provider>
  );
};

export const useUniversalLoader = () => useContext(LoaderContext);
