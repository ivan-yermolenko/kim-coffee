var toggleIsLoading = (isLoading) => {
    IsLoading.value = isLoading;
}

var sendRequest = (method, url, data = null, repeatReqCallback = () => {}) => {
    toggleIsLoading(true);

    const options = {
        method,
        headers: {
            'Content-Type': 'application/json',
            },
        credentials: 'include'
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
    // Виконуємо запит
        return fetch(url, options)
            .then(async (response) => {
                setTimeout(() => toggleIsLoading(false), 100);

                const responseBody = await response.json().catch(() => ({})); // Уникаємо помилок, якщо JSON порожній
                if (!response.ok) {
                    var status = response.status;
                    var message = responseBody.message;

                    if (status === 403) {
                        localStorage.removeItem('accessToken');
                        IsAccess.value = false;
                        ChangeState(Routes.Login);
                    } else if (status === 401 && url !== loginUrl) {
                        RefreshToken(repeatReqCallback);
                    }
                    throw new Error(`{ 
                    "statusCode": "${status}", 
                    "message": "${message}"
                }`);
                }
                return responseBody;
            })
            .catch((error) => {
                setTimeout(() => toggleIsLoading(false), 100);
                console.log(error)
                throw error;
            });
    } catch (error) {
        console.log('Main fetch catcher')
        setTimeout(() => toggleIsLoading(false), 100);
    }
}

// AUTH
var DoLogin = function (password) {
    sendRequest('POST', loginUrl, { password }).then((res) => {
        if (res && res.accessToken) {
            IsAccess.value = true;
            localStorage.setItem('accessToken', res.accessToken)
            ChangeState(Routes.AllCertificates)
        }
    }).catch(() => {
        ShowToast('Невірний пароль', 'error')
    })
}

var DoLogout = function () {
    sendRequest('POST', logoutUrl, {}).catch(() => {}).finally(() => {
        localStorage.removeItem('accessToken');
        IsAccess.value = false;
        ChangeState(Routes.Login);
    });
}


var RefreshToken = function (callbackRepeatRequest = () => {}) {
    if (!IsAccess.value) {
        localStorage.removeItem('accessToken');
        ChangeState(Routes.Login)
        return;
    }

    sendRequest('POST', refreshTokenUrl, {}).then((res) => {
        if (res && res.accessToken) {
            IsAccess.value = true;
            localStorage.setItem('accessToken', res.accessToken)
            callbackRepeatRequest()
        } else {
            localStorage.removeItem('accessToken');
            IsAccess.value = false;
            ChangeState(Routes.Login)
        }
    }).catch(() => {
        localStorage.removeItem('accessToken');
        IsAccess.value = false;
        ChangeState(Routes.Login)
    })
}

// DATA
var GetAllCertificates = function (allCertificates) {
    sendRequest('GET', getAllCertificatesUrl, null, () => GetAllCertificates(allCertificates)).then((res) => {
        allCertificates.value = res;
    })
}

var GetCertificate = function (currentCertificate, amountInput, nameInput, callback = () => {}) {
    sendRequest('GET', getCertificateUrl + getHrefInfo().id, null, () => GetCertificate(currentCertificate, amountInput, nameInput)).then((res) => {
        currentCertificate.value = res;
        amountInput.value = res.amount;
        nameInput.value = res.name;
        callback();
    })
}

var UpdateCertificate = function (id, amountInput, nameInput) {
    sendRequest('POST', updateCertificateUrl + id, {
        amount: +amountInput.value,
        name: nameInput.value.trim(),
    }, () => UpdateCertificate(id, amountInput, nameInput)).then((res) => {
        if (res) {
            ShowToast('Баланс сертифіката змінено', 'success')
            amountInput.value = res.amount;
            nameInput.value = res.name;
        }
    }).catch((err) => {
        nameInputValidator(err)
    })
}

var CreateCertificate = function ({ amountInput, nameInput, qrCodeUrl, hasGeneratedQr, lastCreatedId }) {
    toggleIsLoading(true);

    sendRequest('POST', createCertificateUrl, {
        amount: +amountInput.value,
        name: nameInput.value.trim(),
    }, () => CreateCertificate({ amountInput, nameInput, qrCodeUrl, hasGeneratedQr, lastCreatedId })).then((res) => {
        toggleIsLoading(false);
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
        nameInputValidator(error)
    })
}

var DeleteCertificate = function (id, allCertificates) {
    var confirmation = confirm('Ви впевнені, що хочете видалити сертифікат з номером ' + id + '?')
    if (!confirmation) return;

    sendRequest('DELETE', deleteCertificateUrl + id, null, () => DeleteCertificate(id, allCertificates)).then(
        () => {
            allCertificates.value = allCertificates.value.filter((certificate) => certificate.id !== id)
            ShowToast('Сертифікат видалено', 'success');
        }
    )
}

// validators
var nameInputValidator = function (error = '') {
    var errorElement = document.querySelector("[nameInputError]")
    if (!errorElement) return;

    if (error.toString().includes('The name already exists. Please choose a different name.')) {
        errorElement.innerText = 'Сертифікат з таким ім\'ям вже існує';
    }

    setTimeout(() => errorElement.innerText = '', 5000)
}