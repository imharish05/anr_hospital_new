import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '../../services/api';

export const fetchAdminOrders = createAsyncThunk('adminOrders/fetch', async (params = {}, { rejectWithValue }) => {
  try { const res = await api.get('/orders', { params: { page: 1, limit: 10, ...params } }); return res.data; }
  catch (err) { return rejectWithValue(err.response?.data?.message); }
});
// Rejects with the server message (a string). The last failure's code is kept on
// `updateOrderStatus.lastError` so a page can react to it (e.g. REFUND_FAILED).
export const updateOrderStatus = createAsyncThunk('adminOrders/updateStatus', async ({ id, status, paymentStatus, manualRefund }, { rejectWithValue }) => {
  try {
    updateOrderStatus.lastError = null;
    const res = await api.patch(`/orders/${id}/status`, { status, paymentStatus, ...(manualRefund ? { manualRefund: true } : {}) });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('adminOrderStatusChanged', { detail: { id, status } }));
    }
    return res.data.order;
  } catch (err) {
    updateOrderStatus.lastError = err.response?.data || null;
    return rejectWithValue(err.response?.data?.message);
  }
});

const ordersSlice = createSlice({
  name: 'adminOrders',
  initialState: { items: [], total: 0, page: 1, limit: 10, totalPages: 1, loading: false, error: null },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchAdminOrders.pending, (state) => { state.loading = true; })
      .addCase(fetchAdminOrders.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload.orders;
        state.total = action.payload.total;
        state.page = action.payload.page || 1;
        state.totalPages = action.payload.totalPages || 1;
      })
      .addCase(updateOrderStatus.fulfilled, (state, action) => { const idx = state.items.findIndex(o => o.id === action.payload.id); if (idx > -1) state.items[idx] = { ...state.items[idx], ...action.payload, customer: action.payload.customer || state.items[idx].customer }; });
  },
});
export default ordersSlice.reducer;
