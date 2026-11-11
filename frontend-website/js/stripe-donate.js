document.addEventListener('DOMContentLoaded', function () {
  const donateBtn = document.getElementById('stripe-donate-btn');
  if (!donateBtn) return;

  const params = new URLSearchParams(window.location.search);
  const donationStatus = params.get('donation');

  if (donationStatus === 'success') {
    alert('Thank you for your donation. Your payment was successful.');
    const cleanUrl = window.location.origin + window.location.pathname;
    window.history.replaceState({}, document.title, cleanUrl);
  }

  if (donationStatus === 'cancelled') {
    alert('Donation cancelled. No charge was made.');
    const cleanUrl = window.location.origin + window.location.pathname;
    window.history.replaceState({}, document.title, cleanUrl);
  }

  donateBtn.addEventListener('click', async function () {
    const amountInput = document.getElementById('donation-amount');
    const amount = Number(amountInput?.value || 0);

    if (!amount || amount <= 0) {
      alert('Please enter a valid donation amount.');
      return;
    }

    try {
      donateBtn.disabled = true;
      donateBtn.textContent = 'Preparing payment...';

      const configResponse = await fetch('/api/payments/config');
      const config = await configResponse.json();

      if (!config.enabled || !config.publishableKey) {
        alert('Stripe is not configured yet. Add STRIPE_SECRET_KEY and STRIPE_PUBLISHABLE_KEY to the backend environment.');
        return;
      }

      const response = await fetch('/api/payments/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount,
          donorName: 'Church Donation',
          email: '',
          description: 'Church donation'
        })
      });

      const data = await response.json();
      if (!data.success || !data.url) {
        throw new Error(data.error || 'Unable to create payment session.');
      }

      window.location.href = data.url;
    } catch (error) {
      console.error('Stripe donation error:', error);
      alert(error.message || 'Payment failed. Please try again.');
      donateBtn.disabled = false;
      donateBtn.innerHTML = '<i class="fas fa-credit-card"></i> Pay with Card';
    }
  });
});
