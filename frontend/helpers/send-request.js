var activeRequests = 0;
var refreshPromise = null;

var startLoading = () => {
    activeRequests += 1;
    if (IsLoading) IsLoading.value = true;
};

var stopLoading = () => {
    activeRequests = Math.max(0, activeRequests - 1);
    if (activeRequests === 0 && IsLoading) {
        IsLoading.value = false;
    }
};

var redirectToLogin = () => {
    localStorage.removeItem('accessToken');
    if (IsAccess) IsAccess.value = false;
    if (ChangeState) ChangeState(Routes.Login);
};

var refreshAccessToken = () => {
    if (refreshPromise) return refreshPromise;

    if (!IsAccess || !IsAccess.value) {
        redirectToLogin();
        return Promise.resolve(false);
    }

    refreshPromise = fetch(refreshTokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({}),
    })
        .then(async (response) => {
            const body = await response.json().catch(() => ({}));
            if (response.ok && body && body.accessToken) {
                localStorage.setItem('accessToken', body.accessToken);
                if (IsAccess) IsAccess.value = true;
                return true;
            }
            redirectToLogin();
            return false;
        })
        .catch(() => {
            redirectToLogin();
            return false;
        })
        .finally(() => {
            refreshPromise = null;
        });

    return refreshPromise;
};

var sendRequest = async (method, url, data = null, isRetry = false) => {
    startLoading();

    const options = {
        method,
        headers: {
            'Content-Type': 'application/json',
        },
        credentials: 'include',
    };

    const token = localStorage.getItem('accessToken');
    if (token) {
        options.headers['Authorization'] = `Bearer ${token}`;
    }

    // Якщо є дані для відправки (наприклад, при POST чи PUT)
    if (data) {
        options.body = JSON.stringify(data);
    }

    try {
        const response = await fetch(url, options);
        const responseBody = await response.json().catch(() => ({})); // Уникаємо помилок, якщо JSON порожній

        if (!response.ok) {
            var status = response.status;
            var message = responseBody.message;

            if (status === 403) {
                redirectToLogin();
            } else if (status === 401 && url !== loginUrl && url !== refreshTokenUrl && !isRetry) {
                const refreshed = await refreshAccessToken();
                if (refreshed) {
                    return await sendRequest(method, url, data, true);
                }
            }

            throw new Error(JSON.stringify({ statusCode: String(status), message: message || '' }));
        }

        return responseBody;
    } catch (error) {
        console.log(error);
        throw error;
    } finally {
        stopLoading();
    }
};

// AUTH
var DoLogin = function (password) {
    sendRequest('POST', loginUrl, { password }).then((res) => {
        if (res && res.accessToken) {
            IsAccess.value = true;
            localStorage.setItem('accessToken', res.accessToken);
            ChangeState(Routes.AllCertificates);
        }
    }).catch(() => {
        ShowToast('Невірний пароль', 'error');
    });
};

var DoLogout = function () {
    sendRequest('POST', logoutUrl, {}).catch(() => {}).finally(() => {
        redirectToLogin();
    });
};

// DATA
var GetAllCertificates = function (allCertificates, loadError) {
    if (loadError) loadError.value = '';
    return sendRequest('GET', getAllCertificatesUrl, null).then((res) => {
        if (Array.isArray(res)) {
            allCertificates.value = res;
        }
    }).catch(() => {
        if (loadError && IsAccess && IsAccess.value) {
            loadError.value = 'Не вдалося завантажити сертифікати. Перевірте з’єднання та спробуйте ще раз.';
        }
    });
};

var GetCertificate = function (currentCertificate, amountInput, nameInput, callback = () => {}) {
    return sendRequest('GET', getCertificateUrl + getHrefInfo().id, null).then((res) => {
        currentCertificate.value = res;
        amountInput.value = res.amount;
        nameInput.value = res.name;
        callback();
    }).catch(() => {});
};

var UpdateCertificate = function (id, amountInput, nameInput) {
    sendRequest('POST', updateCertificateUrl + id, {
        amount: +amountInput.value,
        name: nameInput.value.trim(),
    }).then((res) => {
        if (res) {
            ShowToast('Баланс сертифіката змінено', 'success');
            amountInput.value = res.amount;
            nameInput.value = res.name;
        }
    }).catch((err) => {
        nameInputValidator(err);
    });
};

var CreateCertificate = function ({ amountInput, nameInput, qrCodeUrl, hasGeneratedQr, lastCreatedId }) {
    sendRequest('POST', createCertificateUrl, {
        amount: +amountInput.value,
        name: nameInput.value.trim(),
    }).then((res) => {
        if (res) {
            amountInput.value = '';
            nameInput.value = '';
            generateQrCode(res.id);
            qrCodeUrl.value = getQrCodeUrl(res.id);
            if (hasGeneratedQr) hasGeneratedQr.value = true;
            if (lastCreatedId) lastCreatedId.value = res.id;
            ShowToast('Сертифікат створено! Натисніть на QR для завантаження', 'success');
        }
    }).catch((error) => {
        nameInputValidator(error);
    });
};

var DeleteCertificate = function (id, allCertificates) {
    var confirmation = confirm('Ви впевнені, що хочете видалити сертифікат з номером ' + id + '?');
    if (!confirmation) return;

    sendRequest('DELETE', deleteCertificateUrl + id, null).then(() => {
        allCertificates.value = (allCertificates.value || []).filter((certificate) => certificate.id !== id);
        ShowToast('Сертифікат видалено', 'success');
    }).catch(() => {
        ShowToast('Не вдалося видалити сертифікат', 'error');
    });
};

// validators
var nameInputValidator = function (error = '') {
    var errorElement = document.querySelector("[nameInputError]");
    if (!errorElement) return;

    if (error.toString().includes('The name already exists. Please choose a different name.')) {
        errorElement.innerText = 'Сертифікат з таким ім\'ям вже існує';
    }

    setTimeout(() => errorElement.innerText = '', 5000);
};